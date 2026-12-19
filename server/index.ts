/**
 * BookMoi demo server: serves the website and the /api the website talks to.
 * Run: node server/index.ts   (Node 22+ runs TypeScript directly)
 */
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '@hono/node-server'
import { Hono, type Context } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import sharp from 'sharp'
import {
  DEMO_PRICES,
  orderTotal,
  isPaid,
  PREVIEW_REDRAWS,
  PORTRAIT_ROUNDS,
  type OrderStatus,
  type ServerBook,
  type ServerCharacter,
  type Shipping,
} from '../src/shared/api.ts'
import { textProvider } from './ai.ts'
import { watermark } from './watermark.ts'
import { pickWorld } from './prompts.ts'
import { config, ensureSessionSecret } from './config.ts'
import * as pipeline from './pipeline.ts'
import { checkSignInCode, getUser, isAdminPhone, listUsers, normPhone, recordSignIn, sendSignInCode, setApproved, smsSignInAvailable } from './users.ts'
import { createBook, getBook, listBooks, nextOrderNumber, NotFound, readImage, saveImage, updateBook } from './store.ts'

// One bad request or background job must never take the whole site down: log it loudly and keep serving.
process.on('uncaughtException', (e) => console.error('CRASH GUARD uncaughtException:', e))
process.on('unhandledRejection', (e) => console.error('CRASH GUARD unhandledRejection:', e))
// Less memory per image on a small server.
sharp.cache(false)
sharp.concurrency(2)

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')

type Role = 'customer' | 'admin'
/** account: the parent's mobile number (+972...); empty for the admin password and local development. */
type Env = { Variables: { role: Role; account: string } }
const app = new Hono<Env>()

// ---------------- sign-in ----------------
// Parents sign in with a code by SMS. Each book belongs to the mobile number that made it, and a parent sees only their own.
// Admins: the numbers in ADMIN_PHONES, or ADMIN_PASSWORD as a backup.

const COOKIE = 'bm_session'
const sign = (v: string) => createHmac('sha256', config.sessionSecret).update(v).digest('base64url')

function makeToken(role: Role, account: string) {
  const v = `${role}.${Buffer.from(account).toString('base64url')}.${Date.now() + 30 * 24 * 3600 * 1000}`
  return `${v}.${sign(v)}`
}

function readToken(token: string | undefined): { role: Role; account: string } | null {
  if (!token) return null
  const [role, account, exp, sig] = token.split('.')
  if (!sig || (role !== 'customer' && role !== 'admin')) return null
  const expected = Buffer.from(sign(`${role}.${account}.${exp}`))
  const got = Buffer.from(sig)
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null
  if (Number(exp) < Date.now()) return null
  return { role, account: Buffer.from(account, 'base64url').toString('utf8') }
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

const clientIp = (c: Context<Env>) => c.req.header('x-forwarded-for')?.split(',')[0].trim() || 'local'

/** At most `max` tries per IP per hour (stops password guessing and form spam). */
function limiter(max: number) {
  const hits = new Map<string, number[]>()
  return (c: Context<Env>) => {
    const ip = clientIp(c)
    const now = Date.now()
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000)
    if (recent.length >= max) return false
    recent.push(now)
    hits.set(ip, recent)
    return true
  }
}

function startSession(c: Context<Env>, role: Role, account: string) {
  setCookie(c, COOKIE, makeToken(role, account), {
    httpOnly: true,
    sameSite: 'Lax',
    secure: c.req.url.startsWith('https') || c.req.header('x-forwarded-proto') === 'https',
    path: '/',
    maxAge: 30 * 24 * 3600,
  })
}

const codeRequests = limiter(10)

/** Sign-in: we text a 6-digit code to an Israeli mobile number. */
app.post('/api/auth/sms/start', async (c) => {
  if (!smsSignInAvailable()) return c.json({ error: 'הכניסה עם SMS עוד לא הוגדרה באתר.' }, 503)
  if (!codeRequests(c)) return c.json({ error: 'יותר מדי בקשות. נסו שוב בעוד שעה.' }, 429)
  const { phone } = await c.req.json<{ phone: string }>().catch(() => ({ phone: '' }))
  const number = normPhone(String(phone ?? ''))
  if (!number) return c.json({ error: 'צריך מספר נייד ישראלי, למשל 050-1234567.' }, 400)
  try {
    if ((await sendSignInCode(number)) === 'too-many') return c.json({ error: 'כבר שלחנו כמה קודים למספר הזה. חכו כמה דקות ונסו שוב.' }, 429)
  } catch (e) {
    console.error('sign-in SMS failed:', e)
    return c.json({ error: 'לא הצלחנו לשלוח את ההודעה. נסו שוב עוד מעט.' }, 502)
  }
  return c.json({ ok: true })
})

const codeChecks = limiter(30)

app.post('/api/auth/sms/verify', async (c) => {
  if (!codeChecks(c)) return c.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד שעה.' }, 429)
  const { phone, code } = await c.req.json<{ phone: string; code: string }>().catch(() => ({ phone: '', code: '' }))
  const number = normPhone(String(phone ?? ''))
  let ok = false
  try {
    ok = !!number && (await checkSignInCode(number, String(code ?? '')))
  } catch (e) {
    console.error('sign-in code check failed:', e)
    return c.json({ error: 'לא הצלחנו לבדוק את הקוד. נסו שוב עוד מעט.' }, 502)
  }
  if (!ok || !number) return c.json({ error: 'הקוד לא נכון או שפג תוקפו. אפשר לבקש קוד חדש.' }, 401)
  await recordSignIn(number)
  startSession(c, isAdminPhone(number) ? 'admin' : 'customer', number)
  return c.json({ ok: true })
})

const passwordTries = limiter(10)

/** Backup admin door (ADMIN_PASSWORD). Parents sign in by SMS. */
app.post('/api/login', async (c) => {
  if (!passwordTries(c)) return c.json({ error: 'יותר מדי ניסיונות. נסו שוב בעוד שעה.' }, 429)
  const { password } = await c.req.json<{ password: string }>().catch(() => ({ password: '' }))
  if (!config.adminPassword || !same(String(password ?? ''), config.adminPassword)) return c.json({ error: 'הסיסמה לא נכונה' }, 401)
  startSession(c, 'admin', '')
  return c.json({ role: 'admin' })
})

app.post('/api/logout', (c) => {
  deleteCookie(c, COOKIE, { path: '/' })
  return c.json({ ok: true })
})

// ---------------- feedback (public: anyone who finds the site can write to Tal) ----------------

const FEEDBACK_FILE = () => path.join(config.dataDir, 'feedback.jsonl')
const feedbackTries = limiter(5)

app.post('/api/feedback', async (c) => {
  if (!feedbackTries(c)) return c.json({ error: 'קיבלנו כבר כמה הודעות ממך. אפשר לנסות שוב בעוד שעה.' }, 429)
  const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)
  // A hidden field people never see: bots fill it in.
  if (String(body.website ?? '')) return c.json({ ok: true })
  const str = (k: string, max: number) => String(body[k] ?? '').trim().slice(0, max)
  const entry = {
    at: new Date().toISOString(),
    message: str('message', 3000),
    name: str('name', 80),
    email: str('email', 120),
    wantsAccess: body.wantsAccess === true,
    page: str('page', 100),
  }
  if (!entry.message && !entry.wantsAccess) return c.json({ error: 'כתבו לנו משהו קצר, או סמנו שתרצו לנסות.' }, 400)
  if (entry.wantsAccess && !entry.email) return c.json({ error: 'כדי שנוכל לעדכן אתכם, צריך נייד או מייל.' }, 400)
  await fs.mkdir(config.dataDir, { recursive: true })
  await fs.appendFile(FEEDBACK_FILE(), JSON.stringify(entry) + '\n')
  return c.json({ ok: true })
})

const PUBLIC_API = ['/api/login', '/api/logout', '/api/feedback', '/api/auth/config', '/api/auth/sms/start', '/api/auth/sms/verify']

/** What the sign-in screen needs before anyone is signed in. */
app.get('/api/auth/config', (c) =>
  c.json({ sms: smsSignInAvailable(), adminPassword: Boolean(config.adminPassword) }),
)

app.use('/api/*', async (c, next) => {
  if (PUBLIC_API.includes(c.req.path)) return next()
  const who = config.openForDevelopment ? { role: 'admin' as Role, account: '' } : readToken(getCookie(c, COOKIE))
  // "Am I signed in?" is a normal question, not an error.
  if (!who && c.req.path === '/api/me') return c.json({ role: null })
  if (!who) return c.json({ error: 'login' }, 401)
  c.set('role', who.role)
  c.set('account', who.account)
  return next()
})

/** May this person start new books? Admins always; parents once Tal approved their number. */
async function mayCreate(c: Context<Env>) {
  if (c.get('role') === 'admin') return true
  return Boolean((await getUser(c.get('account')))?.approved)
}

/** Books this parent started and has not ordered yet (each one is a free taste). */
async function unpaidBooks(c: Context<Env>) {
  return (await listBooks()).filter((b) => b.owner === c.get('account') && !isPaid(b))
}

app.get('/api/me', async (c) => {
  const admin = c.get('role') === 'admin'
  const unpaid = admin ? [] : await unpaidBooks(c)
  return c.json({
    role: c.get('role'),
    account: c.get('account'),
    canCreate: await mayCreate(c),
    booksPerDay: admin ? null : config.booksPerDay,
    previewsLeft: admin ? null : Math.max(0, config.freePreviews - unpaid.length),
    unpaidBookId: unpaid[0]?.id ?? null,
    mode: config.mode,
    textProvider: textProvider(),
    bookPages: config.bookPages,
    persistentStorage: config.persistentStorage,
  })
})

// ---------------- helpers ----------------

app.onError((err, c) => {
  if (err instanceof NotFound) return c.json({ error: 'לא נמצא' }, 404)
  if (err instanceof pipeline.Busy) return c.json({ error: 'עוד עובדים על הספר הזה. רגע אחד.' }, 409)
  if (err instanceof BadRequest) return c.json({ error: err.message }, 400)
  console.error(err)
  return c.json({ error: 'שגיאה בשרת' }, 500)
})

class BadRequest extends Error {}
const bad = (msg: string): never => {
  throw new BadRequest(msg)
}

/** Customers may change a book before paying, after paying until they send it to print, and when Tal sends it back. */
function assertEditable(book: ServerBook) {
  if (book.order && book.order.status !== 'paid-editing' && book.order.status !== 'returned-to-customer')
    bad('הספר כבר נשלח להדפסה ולא ניתן לשנות אותו')
}

/** Images of the book's pages and cover (not the character portraits, which the parent must judge up close). */
function isPageImage(b: ServerBook, imageId: string) {
  return [b.cover, ...b.pages].some((p) => p && (p.illustration.imageId === imageId || p.illustration.attempts.some((a) => a.imageId === imageId)))
}

const book = (c: Context<Env>) => getBook(c.req.param('id')!)

/** A parent may only see and change their own books (admins: every book). "Not found" rather than "forbidden": don't reveal that a book exists. */
const mine = (c: Context<Env>, b: ServerBook) => c.get('role') === 'admin' || (!!b.owner && b.owner === c.get('account'))
const ownerOnly = async (c: Context<Env>, next: () => Promise<void>) => {
  if (!mine(c, await getBook(c.req.param('id')!))) throw new NotFound()
  return next()
}
app.use('/api/books/:id', ownerOnly)
app.use('/api/books/:id/*', ownerOnly)

// ---------------- books ----------------

interface DraftCharacter {
  id: string
  role: 'protagonist' | 'supporting'
  name: string
  kind: ServerCharacter['kind']
  pronouns: ServerCharacter['pronouns']
  appearanceNotes: string
  identifyingFeatures: string[]
  clothing: ServerCharacter['clothing']
}

interface DraftUpload {
  draftId: string
  readerAge: number
  vocalized: boolean
  generationPreference: 'suggestions' | 'direct'
  idea: string
  theme: string
  characters: DraftCharacter[]
}

app.post('/api/books', async (c) => {
  if (!(await mayCreate(c))) return c.json({ error: 'החשבון שלכם עוד מחכה לאישור. נעדכן במייל כשאפשר להתחיל.' }, 403)
  if (c.get('role') !== 'admin') {
    const since = Date.now() - 24 * 3600_000
    const today = (await listBooks()).filter((b) => b.owner === c.get('account') && Date.parse(b.createdAt) > since).length
    if (today >= config.booksPerDay) return c.json({ error: `אפשר להתחיל עד ${config.booksPerDay} ספרים ביממה. נסו שוב מחר.` }, 429)
    // Each book drawn before payment is a free taste that costs real money: one open taste per parent.
    const unpaid = (await unpaidBooks(c)).length
    if (unpaid >= config.freePreviews)
      return c.json(
        {
          error:
            config.freePreviews === 1
              ? 'כבר יש לכם ספר שעוד לא הוזמן. אפשר להמשיך אותו ולהזמין אותו, ואז להתחיל ספר חדש.'
              : `כבר יש לכם ${unpaid} ספרים שעוד לא הוזמנו. אפשר להזמין אחד מהם, ואז להתחיל ספר חדש.`,
        },
        429,
      )
  }
  const body = await c.req.parseBody({ all: true })
  const draft = JSON.parse(String(body.draft ?? '{}')) as DraftUpload
  if (!draft.idea?.trim()) bad('חסר רעיון לסיפור')
  if (!(draft.readerAge >= 2 && draft.readerAge <= 6)) bad('חסר גיל הקורא')
  if (!draft.characters?.length || draft.characters.length > 3) bad('צריך בין דמות אחת לשלוש')
  const id = randomUUID()
  const now = new Date().toISOString()
  const newBook: ServerBook = {
    id,
    owner: c.get('account') || undefined,
    draftId: String(draft.draftId ?? ''),
    createdAt: now,
    updatedAt: now,
    readerAge: draft.readerAge,
    vocalized: draft.vocalized !== false,
    generationPreference: draft.generationPreference === 'direct' ? 'direct' : 'suggestions',
    idea: draft.idea.trim().slice(0, 5000),
    theme: (draft.theme ?? '').trim().slice(0, 300),
    stage: 'characters',
    characters: [],
    ideas: [],
    title: '',
    titleVocalized: '',
    world: '',
    outfits: {},
    cover: null,
    pages: [],
    job: null,
    order: null,
    costs: { images: 0, judgeCalls: 0, textCalls: 0, usd: 0 },
  }
  await createBook(newBook)
  for (const ch of draft.characters) {
    if (!ch.name?.trim()) bad('לכל דמות צריך שם')
    const files = ([] as unknown[]).concat(body[`photo:${ch.id}`] ?? []).filter((f): f is File => f instanceof File)
    if (!files.length) bad(`חסרה תמונה של ${ch.name}`)
    const photoIds: string[] = []
    for (const f of files.slice(0, 4)) {
      const resized = await sharp(Buffer.from(await f.arrayBuffer()))
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 90 })
        .toBuffer()
        .catch(() => bad(`לא הצלחנו לקרוא את התמונה ${f.name}`))
      photoIds.push(await saveImage(id, resized))
    }
    newBook.characters.push({
      id: ch.id,
      role: ch.role === 'protagonist' ? 'protagonist' : 'supporting',
      name: ch.name.trim().slice(0, 40),
      kind: ch.kind ?? 'child',
      pronouns: ch.pronouns ?? null,
      appearanceNotes: (ch.appearanceNotes ?? '').slice(0, 1000),
      identifyingFeatures: (ch.identifyingFeatures ?? []).slice(0, 10),
      clothing: ch.clothing === 'keep-reference' ? 'keep-reference' : 'story-appropriate',
      photoIds,
      description: '',
      status: 'generating',
      candidates: [],
      rounds: 0,
      approvedImageId: null,
      feedback: '',
      error: null,
    })
  }
  const hero = newBook.characters.find((x) => x.role === 'protagonist')?.name ?? ''
  const world = pickWorld(await pipeline.worldsUsed(hero))
  await updateBook(id, (b) => {
    b.characters = newBook.characters
    b.world = world
  })
  const started = await pipeline.startPortraits(
    id,
    newBook.characters.map((ch) => ch.id),
  )
  return c.json(started)
})

/** Light list for "My books": the parent's own books (admins: every book). */
app.get('/api/books', async (c) =>
  c.json(
    (await listBooks()).filter((b) => mine(c, b)).map((b) => ({
      id: b.id,
      draftId: b.draftId,
      title: b.title,
      titleVocalized: b.titleVocalized,
      stage: b.stage,
      createdAt: b.createdAt,
      names: b.characters.map((x) => x.name),
      coverImageId: b.cover?.illustration.imageId ?? b.characters[0]?.approvedImageId ?? b.characters[0]?.photoIds[0] ?? null,
      order: b.order ? { number: b.order.number, status: b.order.status } : null,
    })),
  ),
)

app.get('/api/books/:id', async (c) => c.json(await book(c)))

app.get('/api/books/:id/images/:imageId', async (c) => {
  const imageId = c.req.param('imageId')
  const b = await book(c)
  // Before payment the parent gets a smaller, marked preview of the pages. The customer screens show the same to Tal;
  // the admin screens ask for the original.
  const original = c.req.query('original') === '1' && c.get('role') === 'admin'
  const marked = !isPaid(b) && !original && isPageImage(b, imageId)
  // Same address before and after payment, so the browser asks again each time and gets "not changed" cheaply.
  const etag = `"${imageId}-${marked ? 'preview' : 'full'}"`
  const headers = { 'Cache-Control': 'private, no-cache', ETag: etag }
  if (c.req.header('If-None-Match') === etag) return c.body(null, 304, headers)
  const data = await readImage(b.id, imageId)
  if (marked) return c.body(new Uint8Array(await watermark(data)), 200, { ...headers, 'Content-Type': 'image/jpeg' })
  return c.body(new Uint8Array(data), 200, { ...headers, 'Content-Type': imageId.endsWith('.png') ? 'image/png' : 'image/jpeg' })
})

app.post('/api/books/:id/characters/:cid/redo', async (c) => {
  const b = await book(c)
  assertEditable(b)
  if (b.stage !== 'characters' && b.stage !== 'story') bad('אחרי שהסיפור נכתב לא מחליפים דמות')
  const { feedback = '' } = await c.req.json<{ feedback?: string }>().catch(() => ({} as Record<string, never>))
  const ch = b.characters.find((x) => x.id === c.req.param('cid'))
  if (!ch) throw new NotFound()
  // Trying again after a failed drawing is free of this cap; asking for new options is not.
  if (ch.status !== 'failed' && ch.rounds >= PORTRAIT_ROUNDS && c.get('role') !== 'admin')
    bad(`אפשר לבקש עד ${PORTRAIT_ROUNDS} סבבי ציור לכל דמות. בחרו את האפשרות הכי דומה, ובשלב הבא אפשר לבקש תיקונים בעמודים.`)
  return c.json(await pipeline.startPortraits(b.id, [ch.id], feedback.slice(0, 500)))
})

app.post('/api/books/:id/characters/:cid/approve', async (c) => {
  const b = await book(c)
  assertEditable(b)
  if (b.stage !== 'characters' && b.stage !== 'story') bad('כבר מאוחר מדי לשנות')
  const { imageId } = await c.req.json<{ imageId: string }>()
  return c.json(await pipeline.approvePortrait(b.id, c.req.param('cid'), imageId))
})

app.post('/api/books/:id/ideas', async (c) => {
  const b = await book(c)
  if (b.stage !== 'story') bad('קודם מאשרים את הדמויות')
  return c.json(await pipeline.startIdeas(b.id))
})

app.post('/api/books/:id/story', async (c) => {
  const b = await book(c)
  if (b.stage !== 'story') bad('קודם מאשרים את הדמויות')
  const { direction = '', notes = '', textAmount = 'normal' } = await c.req
    .json<{ direction?: string; notes?: string; textAmount?: string }>()
    .catch(() => ({} as Record<string, never>))
  await updateBook(b.id, (x) => {
    x.textAmount = textAmount === 'less' || textAmount === 'more' ? textAmount : 'normal'
  })
  return c.json(await pipeline.startStory(b.id, direction.slice(0, 1000), notes.slice(0, 2000)))
})

app.post('/api/books/:id/pages/:pid/text', async (c) => {
  const b = await book(c)
  assertEditable(b)
  if (b.stage !== 'review') bad('אפשר לערוך אחרי שהספר מוכן')
  const { text, mode } = await c.req.json<{ text: string; mode: 'preserve-rest' | 'revise-rest' }>()
  if (!text?.trim()) bad('הטקסט ריק')
  return c.json(await pipeline.startEdit(b.id, c.req.param('pid'), text.trim().slice(0, 1500), mode === 'revise-rest' ? 'revise-rest' : 'preserve-rest'))
})

app.post('/api/books/:id/pages/:pid/redraw', async (c) => {
  const b = await book(c)
  assertEditable(b)
  if (b.stage !== 'review') bad('אפשר לצייר מחדש אחרי שהספר מוכן')
  const page = [b.cover, ...b.pages].find((p) => p?.id === c.req.param('pid'))
  if (!page) throw new NotFound()
  if (!isPaid(b)) {
    if (page.illustration.status === 'pending' && !page.illustration.imageId) bad('העמוד הזה יצויר אחרי ההזמנה')
    if ((b.previewRedraws ?? 0) >= PREVIEW_REDRAWS) bad('נגמרו הציורים החוזרים של התצוגה המקדימה. אחרי ההזמנה אפשר לבקש עוד.')
    await updateBook(b.id, (x) => {
      x.previewRedraws = (x.previewRedraws ?? 0) + 1
    })
  }
  const { note = '' } = await c.req.json<{ note?: string }>().catch(() => ({} as Record<string, never>))
  return c.json(await pipeline.startIllustrate(b.id, [page.id], note.slice(0, 500)))
})

app.post('/api/books/:id/pages/:pid/choose', async (c) => {
  const b = await book(c)
  assertEditable(b)
  const { imageId } = await c.req.json<{ imageId: string }>()
  return c.json(await pipeline.chooseAttempt(b.id, c.req.param('pid'), imageId))
})

/** Retry a failed job: whatever stage the book is stuck in. */
app.post('/api/books/:id/retry', async (c) => {
  const b = await book(c)
  if (b.stage === 'characters') {
    const ids = b.characters.filter((x) => x.status === 'failed' || x.status === 'generating').map((x) => x.id)
    return c.json(ids.length ? await pipeline.startPortraits(b.id, ids) : b)
  }
  if (b.stage === 'writing') {
    await updateBook(b.id, (x) => {
      x.stage = 'story'
    })
    return c.json(await pipeline.startStory(b.id, '', ''))
  }
  // Before payment only the pages of the free taste are retried.
  const missing = [b.cover, ...b.pages]
    .filter((p) => p && p.illustration.status !== 'ready' && (isPaid(b) || p.illustration.status !== 'pending'))
    .map((p) => p!.id)
  if (missing.length) {
    const started = await pipeline.startIllustrate(b.id, missing, '')
    if (b.stage === 'illustrating') await updateBook(b.id, (x) => void (x.stage = 'review'))
    return c.json(started)
  }
  if (b.stage === 'illustrating') return c.json(await updateBook(b.id, (x) => void (x.stage = 'review')))
  return c.json(b)
})

// ---------------- order (demo checkout, nobody is charged) ----------------

app.post('/api/books/:id/order', async (c) => {
  const b = await book(c)
  if (b.order) bad('הספר כבר שולם')
  if (b.stage !== 'review') bad('הספר עוד לא מוכן להזמנה')
  if (pipeline.isRunning(b.id)) bad('עוד עובדים על הספר. רגע אחד.')
  const { shipping, copies } = await c.req.json<{ shipping: Shipping; copies: number }>()
  const s = Object.fromEntries(
    ['fullName', 'phone', 'email', 'street', 'city', 'zip', 'notes'].map((k) => [k, String(shipping?.[k as keyof Shipping] ?? '').trim().slice(0, 200)]),
  ) as unknown as Shipping
  if (!s.fullName || !s.phone || !s.street || !s.city) bad('חסרים פרטי משלוח')
  const n = Math.min(5, Math.max(1, Math.floor(Number(copies) || 1)))
  const number = await nextOrderNumber()
  const now = new Date().toISOString()
  const paid = await updateBook(b.id, (x) => {
    x.order = {
      number,
      placedAt: now,
      shipping: s,
      copies: n,
      unitPrice: DEMO_PRICES.unit,
      shippingPrice: DEMO_PRICES.shipping,
      total: orderTotal(n),
      payment: 'demo-no-charge',
      status: 'paid-editing',
      adminNote: '',
      history: [{ at: now, status: 'paid-editing', note: 'התשלום התקבל (דמו, בלי חיוב). מציירים את שאר העמודים.' }],
    }
  })
  // Paid: now draw every page that waited for the order.
  const rest = [paid.cover, ...paid.pages].filter((p) => p && p.illustration.status !== 'ready').map((p) => p!.id)
  return c.json(rest.length ? await pipeline.startIllustrate(b.id, rest, '') : paid)
})

/** The parent is happy with every page: send the book to Tal's check before print. */
app.post('/api/books/:id/submit', async (c) => {
  const b = await book(c)
  if (!b.order) bad('קודם מזמינים')
  if (b.order!.status !== 'paid-editing' && b.order!.status !== 'returned-to-customer') bad('הספר כבר נשלח')
  if (pipeline.isRunning(b.id)) bad('עוד עובדים על הספר. רגע אחד.')
  if ([b.cover, ...b.pages].some((p) => !p || p.illustration.status !== 'ready')) bad('יש עמודים בלי איור')
  const now = new Date().toISOString()
  return c.json(
    await updateBook(b.id, (x) => {
      x.stage = 'ordered'
      x.order!.status = 'awaiting-review'
      x.order!.history.push({ at: now, status: 'awaiting-review', note: 'ההורה אישר את הספר. ממתין לבדיקה לפני הדפסה.' })
    }),
  )
})

// ---------------- admin (Tal's manual review) ----------------

app.use('/api/admin/*', async (c, next) => {
  if (c.get('role') !== 'admin') return c.json({ error: 'רק למנהל' }, 403)
  return next()
})

app.get('/api/admin/books', async (c) => c.json(await listBooks()))

/** Who signed in, and who may make books. */
app.get('/api/admin/users', async (c) => c.json(await listUsers()))

app.post('/api/admin/users', async (c) => {
  const { phone, approved } = await c.req.json<{ phone: string; approved: boolean }>()
  const number = normPhone(String(phone ?? ''))
  if (!number) bad('צריך מספר נייד ישראלי, למשל 050-1234567')
  await setApproved(number!, approved === true)
  return c.json(await listUsers())
})

app.post('/api/admin/books/:id/pages/:pid/review', async (c) => {
  const { verdict, note = '' } = await c.req.json<{ verdict: 'approved' | 'rejected' | null; note?: string }>()
  return c.json(
    await updateBook(c.req.param('id'), (b) => {
      const p = [b.cover, ...b.pages].find((x) => x?.id === c.req.param('pid'))
      if (!p) throw new NotFound()
      p.illustration.review = verdict ? { verdict, note: note.slice(0, 500), at: new Date().toISOString() } : null
    }),
  )
})

const ORDER_STATUSES: OrderStatus[] = ['paid-editing', 'awaiting-review', 'approved-for-print', 'printing', 'shipped', 'returned-to-customer']

app.post('/api/admin/books/:id/order', async (c) => {
  const { status, note = '' } = await c.req.json<{ status: OrderStatus; note?: string }>()
  if (!ORDER_STATUSES.includes(status)) bad('סטטוס לא מוכר')
  return c.json(
    await updateBook(c.req.param('id'), (b) => {
      if (!b.order) bad('אין הזמנה')
      b.order!.status = status
      b.order!.adminNote = note.slice(0, 1000)
      b.order!.history.push({ at: new Date().toISOString(), status, note: note.slice(0, 1000) })
      if (status === 'returned-to-customer') b.stage = 'review'
    }),
  )
})

/** Judge scores next to Tal's verdicts, one row per page try: for tuning the checker later. */
app.get('/api/admin/feedback', async (c) => {
  const text = await fs.readFile(FEEDBACK_FILE(), 'utf8').catch(() => '')
  const rows = text
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l)
      } catch {
        return null
      }
    })
    .filter(Boolean)
  return c.json(rows.reverse())
})

app.get('/api/admin/review-log.csv', async (c) => {
  const rows = [['book', 'order', 'page', 'try', 'chosen', 'judge_pass', 'judge_scores', 'judge_extra', 'judge_problems', 'tal_verdict', 'tal_note']]
  for (const b of await listBooks()) {
    for (const p of [b.cover, ...b.pages]) {
      if (!p) continue
      p.illustration.attempts.forEach((a, i) => {
        const chosen = a.imageId === p.illustration.imageId
        rows.push([
          b.title || b.id,
          b.order?.number ?? '',
          p.number === 0 ? 'cover' : String(p.number),
          String(i + 1),
          chosen ? 'yes' : '',
          a.judge ? String(a.judge.pass) : '',
          a.judge ? Object.entries(a.judge.scores).map(([k, v]) => `${k}:${v}`).join(' ') : '',
          a.judge?.extra.join('; ') ?? '',
          a.judge?.problems ?? '',
          chosen ? (p.illustration.review?.verdict ?? '') : '',
          chosen ? (p.illustration.review?.note ?? '') : '',
        ])
      })
    }
  }
  const csv = '﻿' + rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n')
  return c.body(csv, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="review-log.csv"' })
})

// ---------------- website ----------------

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.md': 'text/plain; charset=utf-8',
}

/** The site's public address: SITE_URL when set (a real domain), otherwise whatever address the visitor used. */
function siteUrl(c: Context<Env>) {
  if (config.siteUrl) return config.siteUrl.replace(/\/+$/, '')
  const u = new URL(c.req.url)
  const proto = c.req.header('x-forwarded-proto') ?? u.protocol.replace(':', '')
  return `${proto}://${c.req.header('x-forwarded-host') ?? u.host}`
}

app.get('/robots.txt', (c) =>
  c.text(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${siteUrl(c)}/sitemap.xml\n`),
)

app.get('/sitemap.xml', (c) =>
  c.body(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      `  <url><loc>${siteUrl(c)}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n` +
      `  <url><loc>${siteUrl(c)}/questions</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>\n</urlset>\n`,
    200,
    { 'Content-Type': 'application/xml; charset=utf-8' },
  ),
)

/** Pages with their own address: their own title, description and canonical address for Google. */
const PAGES: Record<string, (html: string) => string> = {
  '/questions': (html) =>
    html
      .replace(/<title>[^<]*<\/title>/, '<title>שאלות נפוצות על ספר ילדים אישי | בדמותי</title>')
      .replace(
        /(<meta\s+name="description"\s+content=")[^"]*"/,
        '$1איך עובד ספר ילדים מותאם אישית: אילו תמונות צריך, מה אם האיור לא דומה, לאיזה גיל, ואיך משנים את הספר לפני שמזמינים."',
      )
      .replace('<link rel="canonical" href="__SITE_URL__/" />', '<link rel="canonical" href="__SITE_URL__/questions" />')
      .replace('<meta property="og:url" content="__SITE_URL__/" />', '<meta property="og:url" content="__SITE_URL__/questions" />'),
}

/** index.html with the site's real address filled in (search engines and link previews need full addresses). */
async function indexHtml(c: Context<Env>) {
  const index = await fs.readFile(path.join(DIST, 'index.html'), 'utf8').catch(() => null)
  if (!index) return c.text('Run "npm run build" first.', 404)
  const verify = config.googleVerification.replace(/[^\w-]/g, '')
  const page = PAGES[new URL(c.req.url).pathname.replace(/\/+$/, '')]
  const html = (page ? page(index) : index)
    .replaceAll('__SITE_URL__', siteUrl(c))
    .replace('</head>', verify ? `  <meta name="google-site-verification" content="${verify}" />\n  </head>` : '</head>')
  return c.html(html, 200, { 'Cache-Control': 'no-cache' })
}

app.get('*', async (c) => {
  const rel = decodeURIComponent(new URL(c.req.url).pathname).replace(/^\/+/, '') || 'index.html'
  if (rel === 'index.html') return indexHtml(c)
  // One address per page (Google counts "/questions/" and "/questions" as two).
  if (rel.endsWith('/')) return c.redirect('/' + rel.replace(/\/+$/, ''), 301)
  const file = path.join(DIST, path.normalize(rel))
  if (!file.startsWith(DIST)) return c.notFound()
  try {
    const data = await fs.readFile(file)
    const ext = path.extname(file)
    return c.body(new Uint8Array(data), 200, {
      'Content-Type': TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': rel.startsWith('assets/')
        ? 'public, max-age=31536000, immutable'
        : rel.startsWith('samples/')
          ? 'public, max-age=86400'
          : 'no-cache',
    })
  } catch {
    return indexHtml(c)
  }
})

await fs.mkdir(config.dataDir, { recursive: true })
await ensureSessionSecret()
await pipeline.recoverInterrupted().catch((e) => console.error('could not recover interrupted work:', e))
serve({ fetch: app.fetch, port: config.port }, () => {
  console.log(
    `BookMoi on http://localhost:${config.port}  mode=${config.mode}  text=${textProvider()}  data=${config.dataDir}` +
      (config.openForDevelopment ? '  (no TWILIO_VERIFY_SID / ADMIN_PASSWORD: open to anyone, local use only)' : '') +
      (config.persistentStorage ? '' : '  WARNING: no volume, books are lost on every deploy'),
  )
})
