/**
 * Parents' accounts: who signed in with a code by SMS, and whom Tal let in to make books.
 * An account is an Israeli mobile number. One small JSON file in the data folder; Tal approves people from the admin screen.
 */
import { createHash, randomInt, randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from './config.ts'

export interface User {
  /** Israeli mobile number in international form, e.g. +972501234567. */
  phone: string
  /** Tal let this person make books (drawing costs real money, so not everyone who signs in may). */
  approved: boolean
  /** When they first signed in; empty for a number Tal approved before the person ever signed in. */
  firstSeenAt: string
  lastSeenAt: string
}

const FILE = () => path.join(config.dataDir, 'users.json')
let queue: Promise<unknown> = Promise.resolve()

/**
 * "050-123-4567", "0501234567", "+972 50 123 4567", "972501234567" → "+972501234567".
 * Only Israeli mobile numbers: codes are sent nowhere else (that also blocks paid-SMS abuse abroad).
 */
export function normPhone(raw: string): string | null {
  let d = String(raw ?? '').replace(/[^\d+]/g, '')
  if (d.startsWith('+')) d = d.slice(1)
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('972')) d = d.slice(3)
  if (d.startsWith('0')) d = d.slice(1)
  return /^5\d{8}$/.test(d) ? `+972${d}` : null
}

export const isAdminPhone = (phone: string) => config.adminPhones.includes(phone)

async function readAll(): Promise<Record<string, User>> {
  try {
    return JSON.parse(await fs.readFile(FILE(), 'utf8')) as Record<string, User>
  } catch {
    return {}
  }
}

/** Read-modify-write, one at a time. */
function change<T>(fn: (all: Record<string, User>) => T): Promise<T> {
  const next = queue.catch(() => undefined).then(async () => {
    const all = await readAll()
    const out = fn(all)
    await fs.mkdir(config.dataDir, { recursive: true })
    const tmp = `${FILE()}.${randomUUID()}.tmp`
    await fs.writeFile(tmp, JSON.stringify(all, null, 1))
    await fs.rename(tmp, FILE())
    return out
  })
  queue = next
  return next
}

const blank = (phone: string): User => ({ phone, approved: false, firstSeenAt: '', lastSeenAt: '' })

export async function getUser(phone: string): Promise<User | null> {
  return (await readAll())[phone] ?? null
}

export async function listUsers(): Promise<User[]> {
  return Object.values(await readAll()).sort((a, b) => (b.lastSeenAt || '').localeCompare(a.lastSeenAt || ''))
}

export function recordSignIn(phone: string): Promise<User> {
  return change((all) => {
    const now = new Date().toISOString()
    const u = all[phone] ?? blank(phone)
    u.firstSeenAt ||= now
    u.lastSeenAt = now
    all[phone] = u
    return u
  })
}

/** Tal lets someone in (or out). Works for a number that never signed in yet. */
export function setApproved(phone: string, approved: boolean): Promise<User> {
  return change((all) => {
    const u = all[phone] ?? blank(phone)
    u.approved = approved
    all[phone] = u
    return u
  })
}

// ---------------- sign-in with a code by SMS ----------------
// On the site: Twilio Verify sends and checks the code (it also blocks SMS-pumping fraud).
// Local development without Twilio: the code is printed in the server log.

const twilioReady = () => Boolean(config.twilioAccountSid && config.twilioAuthToken && config.twilioVerifySid)
export const smsSignInAvailable = () => twilioReady() || config.openForDevelopment

const sentAt = new Map<string, number[]>()

/** At most 3 codes per number per 15 minutes (each SMS costs money). */
function allowSend(phone: string) {
  const now = Date.now()
  const recent = (sentAt.get(phone) ?? []).filter((t) => now - t < 15 * 60_000)
  if (recent.length >= 3) return false
  recent.push(now)
  sentAt.set(phone, recent)
  return true
}

async function twilio(endpoint: 'Verifications' | 'VerificationCheck', form: Record<string, string>) {
  const res = await fetch(`https://verify.twilio.com/v2/Services/${config.twilioVerifySid}/${endpoint}`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.twilioAccountSid}:${config.twilioAuthToken}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(form),
  })
  const body = (await res.json().catch(() => ({}))) as { status?: string; message?: string }
  return { ok: res.ok, httpStatus: res.status, ...body }
}

interface DevCode {
  hash: string
  until: number
  tries: number
}
const devCodes = new Map<string, DevCode>()
const hashCode = (phone: string, code: string) => createHash('sha256').update(`${config.sessionSecret}:${phone}:${code}`).digest('hex')

export async function sendSignInCode(phone: string): Promise<'sent' | 'too-many'> {
  if (!allowSend(phone)) return 'too-many'
  if (!twilioReady()) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    devCodes.set(phone, { hash: hashCode(phone, code), until: Date.now() + 10 * 60_000, tries: 0 })
    console.log(`[dev] sign-in code for ${phone}: ${code}`)
    return 'sent'
  }
  const r = await twilio('Verifications', { To: phone, Channel: 'sms', Locale: 'he' })
  if (!r.ok) throw new Error(`twilio ${r.httpStatus}: ${r.message ?? ''}`)
  return 'sent'
}

/** True once for the right code. Twilio allows 5 tries per code and expires it after 10 minutes. */
export async function checkSignInCode(phone: string, rawCode: string): Promise<boolean> {
  const code = rawCode.replace(/\D/g, '')
  if (!/^\d{4,10}$/.test(code)) return false
  if (!twilioReady()) {
    const p = devCodes.get(phone)
    if (!p || p.until < Date.now() || p.tries >= 5) return false
    p.tries += 1
    const ok = p.hash === hashCode(phone, code)
    if (ok) devCodes.delete(phone)
    return ok
  }
  const r = await twilio('VerificationCheck', { To: phone, Code: code })
  // 404 = no pending code for this number (expired, used up, or never sent).
  if (!r.ok && r.httpStatus !== 404) throw new Error(`twilio ${r.httpStatus}: ${r.message ?? ''}`)
  return r.status === 'approved'
}
