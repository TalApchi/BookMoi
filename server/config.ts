/**
 * Every setting the server reads from the environment, in one place.
 * On Railway these are set in the service's "Variables" tab.
 */
import path from 'node:path'

const env = process.env
const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d)

export const config = {
  port: num(env.PORT, 8787),
  /** Where books, photos and illustrations are saved. On Railway: the volume mount path. */
  dataDir: path.resolve(env.DATA_DIR || env.RAILWAY_VOLUME_MOUNT_PATH || './data'),
  /** The public address once there is a real domain, e.g. https://bookmoi.co.il (used by Google: sitemap, link previews). */
  siteUrl: env.SITE_URL || '',
  /** The code Google Search Console gives for the "HTML tag" check (only the content="..." part). */
  googleVerification: env.GOOGLE_SITE_VERIFICATION || '',
  /** Sign-in codes by SMS go out through Twilio Verify (Console → Verify → Services). */
  twilioAccountSid: env.TWILIO_ACCOUNT_SID || '',
  twilioAuthToken: env.TWILIO_AUTH_TOKEN || '',
  /** The Verify service id, starts with VA. */
  twilioVerifySid: env.TWILIO_VERIFY_SID || '',
  /** Mobile numbers that get the admin screens, comma separated (Tal's), e.g. 0501234567. */
  adminPhones: (env.ADMIN_PHONES || '')
    .split(',')
    .map((p) => p.replace(/\D/g, '').replace(/^(00)?972/, '').replace(/^0/, ''))
    .filter((p) => /^5\d{8}$/.test(p))
    .map((p) => `+972${p}`),
  /** Backup way into the admin screens, without SMS. Never give it to parents. */
  adminPassword: env.ADMIN_PASSWORD || '',
  /** Old shared beta password. No longer opens anything; still used as the session secret when set, so nobody is signed out by the update. */
  demoPassword: env.DEMO_PASSWORD || '',
  /** Signs the sign-in cookies. When unset, the server makes a random one and keeps it in the data folder (see ensureSessionSecret). */
  sessionSecret: env.SESSION_SECRET || env.DEMO_PASSWORD || '',
  /** New books one approved parent may start per 24 hours (each costs real money to draw). Admins: no limit. */
  booksPerDay: num(env.BOOKS_PER_DAY, 3),
  /** Nothing configured and not on Railway = local development: everyone is admin, no sign-in. */
  openForDevelopment: !env.TWILIO_VERIFY_SID && !env.ADMIN_PASSWORD && !env.DEMO_PASSWORD && !env.RAILWAY_ENVIRONMENT,
  googleKey: env.GOOGLE_API_KEY || env.GEMINI_API_KEY || '',
  anthropicKey: env.ANTHROPIC_API_KEY || '',
  /** "mock" draws placeholder pictures and a canned story: free, for development and tests. */
  mode: (env.GEN_MODE || (env.GOOGLE_API_KEY || env.GEMINI_API_KEY ? 'real' : 'mock')) as 'real' | 'mock',
  imageModel: env.IMAGE_MODEL || 'gemini-3-pro-image',
  /** Vision model: describes the photos and checks every page (the "judge"). */
  visionModel: env.JUDGE_MODEL || 'gemini-3.1-pro-preview',
  /** Story text: Claude when ANTHROPIC_API_KEY is set, otherwise this Gemini model. */
  claudeModel: env.CLAUDE_MODEL || 'claude-opus-5-5',
  geminiTextModel: env.TEXT_MODEL || 'gemini-3.1-pro-preview',
  /** Story spreads (text page + picture page), not counting the cover. 12 spreads = a typical 24-32 page picture book. */
  bookPages: num(env.BOOK_PAGES, 12),
  /** Story pages drawn before payment (plus the cover): the free taste. */
  previewPages: num(env.PREVIEW_PAGES, 2),
  /** How many times a page may be redrawn when the judge rejects it. */
  maxTries: num(env.MAX_TRIES, 3),
  /** Lowest judge score (1-10) a character may get for the page to pass. */
  judgeThreshold: num(env.JUDGE_THRESHOLD, 7),
  /** Pages illustrated at the same time. */
  parallel: num(env.PARALLEL_PAGES, 6),
  /** Price per generated 2K image in USD (Nano Banana Pro list price). */
  imagePriceUsd: num(env.IMAGE_PRICE_USD, 0.134),
  /**
   * Pages drawn after payment go through Google's Batch API: same model and prompt, half price, ready within
   * 24 hours (usually much sooner). BATCH_IMAGES=off draws them right away at full price.
   */
  batchImages: env.BATCH_IMAGES !== 'off',
  /** Batch price as a share of the normal price (Google: 50%). */
  batchPriceFactor: num(env.BATCH_PRICE_FACTOR, 0.5),
  /** How often to ask Google whether a batch is ready. */
  batchPollMs: num(env.BATCH_POLL_MS, 60_000),
  /** Give up on a batch after this long (Google's target is 24 hours) and draw what is missing the normal way. */
  batchTimeoutMs: num(env.BATCH_TIMEOUT_MS, 26 * 3600_000),
  /** Books a parent may have that are not ordered yet: each one is a free taste that costs real money. Admins: no limit. */
  freePreviews: num(env.FREE_PREVIEWS, 1),
  mockDelayMs: num(env.MOCK_DELAY_MS, 400),
  /** False when running on Railway without a volume: every deploy would wipe all books. */
  persistentStorage: Boolean(env.DATA_DIR || env.RAILWAY_VOLUME_MOUNT_PATH || !env.RAILWAY_ENVIRONMENT),
}

export type Config = typeof config

/** Never sign cookies with a guessable secret: without SESSION_SECRET, make a random one once and keep it with the books. */
export async function ensureSessionSecret() {
  if (config.sessionSecret) return
  const { default: fs } = await import('node:fs/promises')
  const { randomBytes } = await import('node:crypto')
  const file = path.join(config.dataDir, 'session-secret.txt')
  let secret = (await fs.readFile(file, 'utf8').catch(() => '')).trim()
  if (secret.length < 32) {
    secret = randomBytes(32).toString('base64url')
    await fs.mkdir(config.dataDir, { recursive: true })
    await fs.writeFile(file, secret, { mode: 0o600 })
  }
  config.sessionSecret = secret
}
