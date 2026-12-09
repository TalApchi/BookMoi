/**
 * Domain model for BookMoi.
 *
 * These types describe *what* a book project is, independent of how it is
 * stored (see src/storage) or shown (see src/screens). Fields marked
 * "future" are defined now so later milestones (story generation,
 * illustration, printing) can plug in without reshaping saved drafts.
 */

/** Increase when the saved shape changes; see migrateProject(). */
export const CURRENT_SCHEMA_VERSION = 1

export type BookLanguage = 'he' // 'en' planned later

export type ReaderAge = 2 | 3 | 4 | 5 | 6
export const READER_AGES: readonly ReaderAge[] = [2, 3, 4, 5, 6]

/** What the parent wants to happen when they press "create". */
export type GenerationPreference =
  | 'suggestions' // show a few story directions first, parent picks one
  | 'direct' // go straight to a full draft

export interface BookSettings {
  language: BookLanguage
  /** null until the parent chooses. */
  readerAge: ReaderAge | null
  /** Hebrew niqqud on all book text. On by default. */
  vocalized: boolean
  generationPreference: GenerationPreference
}

export interface StoryBrief {
  /** Anything from one sentence to a detailed outline. */
  idea: string
  /** Optional theme or message, e.g. "courage", "sharing". */
  theme: string
}

export type CharacterRole = 'protagonist' | 'supporting'
export type CharacterKind = 'child' | 'adult' | 'pet' | 'fictional'
/** Hebrew text is gendered, so the story needs to know how to refer to each character. */
export type Pronouns = 'he' | 'she'
export type ClothingPolicy =
  | 'keep-reference' // keep the outfit seen in the photos
  | 'story-appropriate' // dress for the scene (pajamas at night, coat in snow)

export const MAX_SUPPORTING_CHARACTERS = 2
export const MAX_PHOTOS_PER_CHARACTER = 8

/**
 * Metadata for one uploaded reference photo.
 * The image bytes live separately in the "images" store, keyed by `id`,
 * so project lists stay light and photos load only when shown.
 */
export interface ReferenceImage {
  id: string
  fileName: string
  mimeType: string
  sizeBytes: number
  width: number
  height: number
  addedAt: string // ISO date
}

/**
 * Future: the approved "model sheet" of a character that every
 * illustration will reuse to keep likeness consistent.
 */
export type CharacterApprovalStatus = 'not-started' | 'awaiting-review' | 'approved' | 'changes-requested'

export interface CharacterApproval {
  status: CharacterApprovalStatus
  /** Future: ids of generated reference renders the parent approved. */
  approvedReferenceIds: string[]
  approvedAt: string | null
}

export interface Character {
  id: string
  role: CharacterRole
  name: string
  kind: CharacterKind | null
  pronouns: Pronouns | null
  appearanceNotes: string
  /** Features that must never change: glasses, birthmark, a floppy ear. One per item. */
  identifyingFeatures: string[]
  clothing: ClothingPolicy
  photos: ReferenceImage[]
  approval: CharacterApproval
}

/** Future: how a text edit on one page affects the rest of the book. */
export type PageEditMode =
  | 'preserve-rest' // change only this page
  | 'revise-rest' // rewrite following pages to match

export type IllustrationStatus = 'none' | 'queued' | 'generating' | 'ready' | 'failed'

/** Future: one spread/page of the finished book. Empty in milestone 1. */
export interface BookPage {
  id: string
  pageNumber: number
  text: string
  /** Text with niqqud, when vocalization is on. */
  vocalizedText: string | null
  /** Characters appearing on this page (ids). */
  characterIds: string[]
  illustration: {
    status: IllustrationStatus
    imageId: string | null
  }
}

/** Print format is fixed for launch; exact specs await printer verification. */
export interface PrintFormat {
  id: 'hardcover-standard'
  /** null until the printer confirms. */
  trimSizeMm: { width: number; height: number } | null
  pageCount: number | null
}

export type ProjectStatus = 'draft' // later: 'generating' | 'in-review' | 'ordered' ...

export interface BookProject {
  schemaVersion: number
  id: string
  /** Optional working title. See displayTitle() for the fallback. */
  title: string
  status: ProjectStatus
  createdAt: string
  updatedAt: string
  settings: BookSettings
  brief: StoryBrief
  /** Always contains exactly one protagonist, first. */
  characters: Character[]
  /** Future milestone. */
  pages: BookPage[]
  printFormat: PrintFormat
  /** Set once the parent pressed "create": the book now lives on the server under this id. */
  serverBookId: string | null
}
