import {
  CURRENT_SCHEMA_VERSION,
  type BookProject,
  type Character,
  type CharacterRole,
} from './types'

export function newId(): string {
  return crypto.randomUUID()
}

export function createCharacter(role: CharacterRole): Character {
  return {
    id: newId(),
    role,
    name: '',
    kind: null,
    pronouns: null,
    appearanceNotes: '',
    identifyingFeatures: [],
    clothing: 'story-appropriate',
    photos: [],
    approval: { status: 'not-started', approvedReferenceIds: [], approvedAt: null },
  }
}

export function createProject(): BookProject {
  const now = new Date().toISOString()
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: newId(),
    title: '',
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    settings: {
      language: 'he',
      readerAge: null,
      vocalized: true,
      generationPreference: 'suggestions',
    },
    brief: { idea: '', theme: '' },
    characters: [createCharacter('protagonist')],
    pages: [],
    printFormat: { id: 'hardcover-standard', trimSizeMm: null, pageCount: null },
    serverBookId: null,
  }
}

/**
 * Bring a saved project up to the current shape. Today this only fills
 * missing fields; later schema versions add real migrations here.
 */
export function migrateProject(raw: BookProject): BookProject {
  const base = createProject()
  const characters = (raw.characters ?? []).map((c) => {
    const merged = { ...createCharacter(c.role), ...c }
    // Early drafts stored identifying features as one free-text string.
    const features = merged.identifyingFeatures as unknown
    if (typeof features === 'string') {
      merged.identifyingFeatures = features
        .split(/[\n,،]+/)
        .map((f) => f.trim())
        .filter(Boolean)
    }
    return merged
  })
  if (!characters.some((c) => c.role === 'protagonist')) {
    characters.unshift(createCharacter('protagonist'))
  }
  return {
    ...base,
    ...raw,
    settings: { ...base.settings, ...raw.settings },
    brief: { ...base.brief, ...raw.brief },
    printFormat: { ...base.printFormat, ...raw.printFormat },
    characters,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  }
}

export function protagonistOf(project: BookProject): Character {
  return project.characters.find((c) => c.role === 'protagonist')!
}

export function supportingOf(project: BookProject): Character[] {
  return project.characters.filter((c) => c.role === 'supporting')
}

export function displayTitle(project: BookProject): string {
  if (project.title.trim()) return project.title.trim()
  const name = protagonistOf(project).name.trim()
  return name ? `הספר של ${name}` : 'ספר ללא שם'
}

/** Every image id referenced by the project. */
export function referencedImageIds(project: BookProject): Set<string> {
  return new Set(project.characters.flatMap((c) => c.photos.map((p) => p.id)))
}

export interface ReadinessItem {
  id: string
  label: string
  done: boolean
  /** Where to fix it. */
  section: 'setup' | 'characters'
  /** Soft items are recommendations, not blockers. */
  soft?: boolean
}

/** What the next milestone will need before it can generate a book. */
export function readiness(project: BookProject): ReadinessItem[] {
  const p = protagonistOf(project)
  const items: ReadinessItem[] = [
    { id: 'idea', label: 'רעיון לסיפור', done: project.brief.idea.trim().length > 0, section: 'setup' },
    { id: 'age', label: 'גיל הקורא', done: project.settings.readerAge !== null, section: 'setup' },
    { id: 'p-name', label: 'שם הדמות הראשית', done: p.name.trim().length > 0, section: 'characters' },
    { id: 'p-kind', label: 'סוג הדמות הראשית', done: p.kind !== null, section: 'characters' },
    { id: 'p-pron', label: 'לשון פנייה לדמות הראשית', done: p.pronouns !== null, section: 'characters' },
    { id: 'p-photo', label: 'לפחות תמונה אחת של הדמות הראשית', done: p.photos.length > 0, section: 'characters' },
    {
      id: 'p-photos3',
      label: 'מומלץ: עוד תמונה אחת, של כל הגוף',
      done: p.photos.length >= 2,
      section: 'characters',
      soft: true,
    },
  ]
  supportingOf(project).forEach((c, i) => {
    const who = c.name.trim() || `דמות משנה ${i + 1}`
    items.push(
      { id: `${c.id}-name`, label: `שם לדמות המשנה ${i + 1}`, done: c.name.trim().length > 0, section: 'characters' },
      { id: `${c.id}-photo`, label: `לפחות תמונה אחת של ${who}`, done: c.photos.length > 0, section: 'characters' },
    )
  })
  return items
}

export function updateCharacter(
  project: BookProject,
  characterId: string,
  change: (character: Character) => Character,
): BookProject {
  return { ...project, characters: project.characters.map((c) => (c.id === characterId ? change(c) : c)) }
}

export function characterLabel(character: Character, project: BookProject): string {
  if (character.name.trim()) return character.name.trim()
  if (character.role === 'protagonist') return 'הדמות הראשית'
  return `דמות משנה ${supportingOf(project).indexOf(character) + 1}`
}

/** Whether a wizard step has everything the next milestone needs. */
export function stepComplete(project: BookProject, step: 'setup' | 'characters'): boolean {
  return readiness(project)
    .filter((i) => i.section === step && !i.soft)
    .every((i) => i.done)
}
