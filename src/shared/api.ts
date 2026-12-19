/**
 * The shape of a book once it lives on the server (after the parent presses
 * "create the book"). Shared by the website (src) and the server (server/),
 * so both always agree on what a book looks like.
 *
 * The draft wizard (src/domain) stays in the browser. The server copy starts
 * from that draft and then holds everything generated: character portraits,
 * the story, illustrations, the order and Tal's review.
 */

export type ServerCharacterStatus = 'generating' | 'ready' | 'approved' | 'failed'

export interface PortraitCandidate {
  imageId: string
}

export interface ServerCharacter {
  id: string
  role: 'protagonist' | 'supporting'
  name: string
  kind: 'child' | 'adult' | 'pet' | 'fictional' | null
  pronouns: 'he' | 'she' | null
  appearanceNotes: string
  identifyingFeatures: string[]
  clothing: 'keep-reference' | 'story-appropriate'
  /** The parent's photos, resized on upload. First one is the main face photo. */
  photoIds: string[]
  /** English description written by the vision model from the photos (used in every prompt). */
  description: string
  status: ServerCharacterStatus
  /** Portrait options from the latest round (usually 4). */
  candidates: PortraitCandidate[]
  rounds: number
  approvedImageId: string | null
  /** What the parent asked to change for the next round, if anything. */
  feedback: string
  error: string | null
}

export interface StoryIdea {
  title: string
  summary: string
}

export interface JudgeResult {
  scores: Record<string, number>
  missing: string[]
  extra: string[]
  problems: string
  pass: boolean
  error?: string
}

export interface IllustrationAttempt {
  imageId: string
  at: string
  judge: JudgeResult | null
}

export type IllustrationStatus = 'pending' | 'generating' | 'ready' | 'failed'

export interface Illustration {
  status: IllustrationStatus
  imageId: string | null
  attempts: IllustrationAttempt[]
  /** Set when the text changed after this picture was drawn. */
  outdated: boolean
  /** Tal's manual review, logged next to the automatic judge. */
  review: { verdict: 'approved' | 'rejected'; note: string; at: string } | null
  error: string | null
}

export interface ServerPage {
  id: string
  /** 0 = cover. */
  number: number
  /** What is printed (with niqqud when vocalization is on). */
  text: string
  /** Same text without niqqud (used for editing and rewriting). */
  plainText: string
  /** English scene description for the illustrator. */
  scene: string
  /** Character ids on this page. */
  cast: string[]
  /** Extra figures the story wants visible (e.g. "a friendly owl"); the checker allows them. */
  extras: string
  illustration: Illustration
}

export type BookStage = 'characters' | 'story' | 'writing' | 'illustrating' | 'review' | 'ordered'

export interface Job {
  kind: 'portraits' | 'ideas' | 'story' | 'illustrate' | 'rewrite'
  status: 'running' | 'done' | 'failed'
  message: string
  done: number
  total: number
  startedAt: string
  error: string | null
}

/**
 * 'paid-editing': paid, the rest of the pages are drawn and the parent may still edit.
 * 'awaiting-review': the parent sent the book to print, Tal checks it.
 */
export type OrderStatus = 'paid-editing' | 'awaiting-review' | 'approved-for-print' | 'printing' | 'shipped' | 'returned-to-customer'

export interface Shipping {
  fullName: string
  phone: string
  email: string
  street: string
  city: string
  zip: string
  notes: string
}

export interface Order {
  number: string
  placedAt: string
  shipping: Shipping
  copies: number
  /** Prices in shekels, shown as examples in the demo. */
  unitPrice: number
  shippingPrice: number
  total: number
  /** The demo never charges anyone. */
  payment: 'demo-no-charge'
  status: OrderStatus
  adminNote: string
  history: { at: string; status: OrderStatus; note: string }[]
}

export interface CostLog {
  images: number
  judgeCalls: number
  textCalls: number
  usd: number
}

export interface ServerBook {
  id: string
  /** The parent's mobile number (+972...). Missing on books made before sign-in existed: only admins see those. */
  owner?: string
  draftId: string
  createdAt: string
  updatedAt: string
  readerAge: number
  vocalized: boolean
  generationPreference: 'suggestions' | 'direct'
  idea: string
  theme: string
  stage: BookStage
  characters: ServerCharacter[]
  ideas: StoryIdea[]
  title: string
  /** Title with niqqud, as printed on the cover. */
  titleVocalized: string
  /** The randomly drawn "world" (setting, season, time) that keeps books with the same heroes different. */
  world: string
  /** Default outfit per character id (English, for the illustrator). */
  outfits: Record<string, string>
  cover: ServerPage | null
  pages: ServerPage[]
  job: Job | null
  order: Order | null
  /** Redraws the parent asked for before paying (capped, they cost real money). */
  previewRedraws?: number
  /** How much text per page, relative to what suits the reader's age. */
  textAmount?: TextAmount
  /** Pages being drawn at half price through Google's Batch API (after payment); kept so a restart picks up where it was. */
  imageBatch?: ImageBatchState | null
  costs: CostLog
}

export interface ImageBatchState {
  /** Which drawing round (1..MAX_TRIES): a page the judge rejects goes into the next round. */
  round: number
  /** Pages not finished yet. */
  pending: string[]
  /** Batches waiting at Google: their name, the page ids in them, and when they were sent. */
  batches: { name: string; keys: string[]; submittedAt: string }[]
  /** Best try so far per page, for pages that never pass the judge. */
  best: Record<string, { imageId: string; score: number }>
}

export type TextAmount = 'less' | 'normal' | 'more'

/** Free redraws before payment. */
export const PREVIEW_REDRAWS = 3

/** Portrait rounds per character (the first drawing counts): 4 new options each time, and each round costs real money. */
export const PORTRAIT_ROUNDS = 3

/** Paid: the whole book may be drawn and the images are served clean. */
export const isPaid = (b: { order: Order | null }) => b.order !== null

/** A page that waits for payment before it is drawn. */
export const isLocked = (b: ServerBook, p: ServerPage) => !isPaid(b) && p.illustration.status === 'pending' && !p.illustration.imageId

export type PageEditMode = 'preserve-rest' | 'revise-rest'

export const DEMO_PRICES = { unit: 189, shipping: 25, extraCopy: 149 }

export function orderTotal(copies: number): number {
  return DEMO_PRICES.unit + Math.max(0, copies - 1) * DEMO_PRICES.extraCopy + DEMO_PRICES.shipping
}

export function imageUrl(bookId: string, imageId: string): string {
  return `api/books/${bookId}/images/${imageId}`
}

/** One row of "My books" (GET /api/books). */
export interface BookSummary {
  id: string
  draftId: string
  title: string
  titleVocalized: string
  stage: BookStage
  createdAt: string
  names: string[]
  coverImageId: string | null
  order: { number: string; status: OrderStatus } | null
}
