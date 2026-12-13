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
  /** Password for the whole demo site. Empty = no login (local development only). */
  demoPassword: env.DEMO_PASSWORD || '',
  /** Password that also opens the admin (manual review) screens. Defaults to the demo password. */
  adminPassword: env.ADMIN_PASSWORD || env.DEMO_PASSWORD || '',
  sessionSecret: env.SESSION_SECRET || env.DEMO_PASSWORD || 'dev-only-secret',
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
  mockDelayMs: num(env.MOCK_DELAY_MS, 400),
  /** False when running on Railway without a volume: every deploy would wipe all books. */
  persistentStorage: Boolean(env.DATA_DIR || env.RAILWAY_VOLUME_MOUNT_PATH || !env.RAILWAY_ENVIRONMENT),
}

export type Config = typeof config
