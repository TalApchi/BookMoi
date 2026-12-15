/**
 * Parents' accounts: who signed in with Google, and whom Tal let in to make books.
 * One small JSON file in the data folder; Tal approves people from the admin screen.
 */
import { createHash, createPublicKey, createVerify, randomInt, randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from './config.ts'

export interface User {
  email: string
  name: string
  /** Tal let this person make books (drawing costs real money, so not everyone who signs in may). */
  approved: boolean
  /** When they first signed in; empty for an email Tal approved before the person ever signed in. */
  firstSeenAt: string
  lastSeenAt: string
}

const FILE = () => path.join(config.dataDir, 'users.json')
let queue: Promise<unknown> = Promise.resolve()

export const normEmail = (e: string) => e.trim().toLowerCase()
export const isAdminEmail = (email: string) => config.adminEmails.includes(normEmail(email))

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

export async function getUser(email: string): Promise<User | null> {
  return (await readAll())[normEmail(email)] ?? null
}

export async function listUsers(): Promise<User[]> {
  return Object.values(await readAll()).sort((a, b) => (b.lastSeenAt || '').localeCompare(a.lastSeenAt || ''))
}

export function recordSignIn(email: string, name: string): Promise<User> {
  return change((all) => {
    const key = normEmail(email)
    const now = new Date().toISOString()
    const u = all[key] ?? { email: key, name: '', approved: false, firstSeenAt: '', lastSeenAt: '' }
    u.name = name.slice(0, 80) || u.name
    u.firstSeenAt ||= now
    u.lastSeenAt = now
    all[key] = u
    return u
  })
}

/** Tal lets someone in (or out). Works for an email that never signed in yet. */
export function setApproved(email: string, approved: boolean): Promise<User> {
  return change((all) => {
    const key = normEmail(email)
    const u = all[key] ?? { email: key, name: '', approved: false, firstSeenAt: '', lastSeenAt: '' }
    u.approved = approved
    all[key] = u
    return u
  })
}

// ---------------- Google sign-in ----------------

interface Jwk {
  kid: string
  kty: string
  n: string
  e: string
}
let keys: { list: Jwk[]; until: number } = { list: [], until: 0 }

async function googleKeys(force = false): Promise<Jwk[]> {
  if (!force && Date.now() < keys.until) return keys.list
  const res = await fetch('https://www.googleapis.com/oauth2/v3/certs')
  if (!res.ok) throw new Error(`google certs ${res.status}`)
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 3600)
  keys = { list: ((await res.json()) as { keys: Jwk[] }).keys, until: Date.now() + maxAge * 1000 }
  return keys.list
}

const b64 = (s: string) => Buffer.from(s, 'base64url')

/**
 * Checks the token Google's "Sign in with Google" button gives the browser, the way Google documents it:
 * signed by Google, meant for this site, not expired, and the email address is verified.
 * Returns the person's email and name, or null.
 */
export async function verifyGoogleToken(token: string): Promise<{ email: string; name: string } | null> {
  if (!config.googleClientId) return null
  const [h, p, s] = token.split('.')
  if (!h || !p || !s) return null
  let header: { alg?: string; kid?: string }
  let claims: { iss?: string; aud?: string; exp?: number; email?: string; email_verified?: boolean | string; name?: string }
  try {
    header = JSON.parse(b64(h).toString('utf8'))
    claims = JSON.parse(b64(p).toString('utf8'))
  } catch {
    return null
  }
  if (header.alg !== 'RS256' || !header.kid) return null
  let jwk = (await googleKeys()).find((k) => k.kid === header.kid)
  if (!jwk) jwk = (await googleKeys(true)).find((k) => k.kid === header.kid) // Google rotated its keys
  if (!jwk) return null
  const key = createPublicKey({ key: { kty: jwk.kty, n: jwk.n, e: jwk.e }, format: 'jwk' })
  const ok = createVerify('RSA-SHA256').update(`${h}.${p}`).verify(key, b64(s))
  if (!ok) return null
  if (claims.iss !== 'accounts.google.com' && claims.iss !== 'https://accounts.google.com') return null
  if (claims.aud !== config.googleClientId) return null
  if (!claims.exp || claims.exp * 1000 < Date.now()) return null
  if (!claims.email || !(claims.email_verified === true || claims.email_verified === 'true')) return null
  return { email: normEmail(claims.email), name: claims.name ?? '' }
}

// ---------------- sign-in with a code by email ----------------

interface PendingCode {
  hash: string
  until: number
  tries: number
  sentAt: number[]
}
const codes = new Map<string, PendingCode>()
const hashCode = (email: string, code: string) => createHash('sha256').update(`${config.sessionSecret}:${email}:${code}`).digest('hex')

/** Whether codes can be sent: Resend configured, or local development (the code is printed in the server log). */
export const emailSignInAvailable = () => Boolean(config.resendKey && config.mailFrom) || config.openForDevelopment

/** Makes a 6-digit code valid for 10 minutes and emails it. At most 3 codes per address per 15 minutes. */
export async function sendSignInCode(rawEmail: string): Promise<'sent' | 'too-many'> {
  const email = normEmail(rawEmail)
  const now = Date.now()
  const prev = codes.get(email)
  const sentAt = (prev?.sentAt ?? []).filter((t) => now - t < 15 * 60_000)
  if (sentAt.length >= 3) return 'too-many'
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  codes.set(email, { hash: hashCode(email, code), until: now + 10 * 60_000, tries: 0, sentAt: [...sentAt, now] })
  if (!config.resendKey) {
    console.log(`[dev] sign-in code for ${email}: ${code}`)
    return 'sent'
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: config.mailFrom,
      to: [email],
      subject: `הקוד שלכם לכניסה לבדמותי: ${code}`,
      text: `הקוד שלכם לכניסה לבדמותי: ${code}\n\nהקוד תקף ל-10 דקות. לא ביקשתם להיכנס? אפשר פשוט להתעלם מהמייל.`,
      html: `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:16px;color:#2e2a26">
<p>הקוד שלכם לכניסה לבדמותי:</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px;direction:ltr;text-align:right">${code}</p>
<p>הקוד תקף ל-10 דקות. לא ביקשתם להיכנס? אפשר פשוט להתעלם מהמייל.</p></div>`,
    }),
  })
  if (!res.ok) {
    codes.delete(email)
    throw new Error(`resend ${res.status}: ${(await res.text()).slice(0, 300)}`)
  }
  return 'sent'
}

/** True once for the right code (then the code is used up). 5 wrong tries and the code is gone. */
export function checkSignInCode(rawEmail: string, code: string): boolean {
  const email = normEmail(rawEmail)
  const p = codes.get(email)
  if (!p || p.until < Date.now() || p.tries >= 5) return false
  p.tries += 1
  const ok = p.hash === hashCode(email, code.replace(/\D/g, ''))
  if (ok) codes.set(email, { ...p, hash: '', until: 0 })
  return ok
}
