/**
 * The only module the UI uses to read and write data.
 * Screens never touch IndexedDB directly.
 */
import { migrateProject, newId, referencedImageIds } from '../domain/project'
import { MAX_PHOTOS_PER_CHARACTER, type BookProject, type ReferenceImage } from '../domain/types'
import { STORES, transact } from './db'
import { StorageError } from './errors'

interface ImageRecord {
  id: string
  projectId: string
  blob: Blob
  createdAt: string
}

export async function listProjects(): Promise<BookProject[]> {
  const all = await transact<BookProject[]>([STORES.projects], 'readonly', (tx) =>
    tx.objectStore(STORES.projects).getAll(),
  )
  return all.map(migrateProject).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getProject(id: string): Promise<BookProject> {
  const raw = await transact<BookProject | undefined>([STORES.projects], 'readonly', (tx) =>
    tx.objectStore(STORES.projects).get(id),
  )
  if (!raw) throw new StorageError('not-found')
  return migrateProject(raw)
}

export async function saveProject(project: BookProject): Promise<BookProject> {
  const saved = { ...project, updatedAt: new Date().toISOString() }
  await transact([STORES.projects], 'readwrite', (tx) => {
    tx.objectStore(STORES.projects).put(saved)
  })
  return saved
}

/** Deletes the project and every photo that belongs to it, atomically. */
export async function deleteProject(id: string): Promise<void> {
  await transact([STORES.projects, STORES.images], 'readwrite', (tx) => {
    tx.objectStore(STORES.projects).delete(id)
    const cursorRequest = tx.objectStore(STORES.images).index('byProject').openKeyCursor(IDBKeyRange.only(id))
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result
      if (!cursor) return
      tx.objectStore(STORES.images).delete(cursor.primaryKey)
      cursor.continue()
    }
  })
}

// ---------- Photos ----------

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024
/** Below this (shorter side, px) we warn that likeness may suffer. */
export const LOW_RES_WARNING_PX = 600

export type PhotoProblem = 'type' | 'too-large' | 'unreadable' | 'too-many'

export const PHOTO_PROBLEM_MESSAGES: Record<PhotoProblem, string> = {
  type: 'אפשר להעלות רק תמונות JPG, PNG או WEBP. תמונות HEIC מאייפון אפשר לשמור כ-JPG (באייפון: הגדרות, מצלמה, תבניות, "התאמה מרבית").',
  'too-large': 'התמונה גדולה מ-15MB. נסו תמונה קטנה יותר.',
  unreadable: 'לא הצלחנו לפתוח את הקובץ כתמונה. ייתכן שהוא פגום.',
  'too-many': `אפשר עד ${MAX_PHOTOS_PER_CHARACTER} תמונות לכל דמות.`,
}

export class PhotoError extends Error {
  readonly problem: PhotoProblem
  readonly fileName: string
  constructor(problem: PhotoProblem, fileName: string) {
    super(`photo:${problem}`)
    this.name = 'PhotoError'
    this.problem = problem
    this.fileName = fileName
  }
}

async function readDimensions(file: File): Promise<{ width: number; height: number }> {
  try {
    const bitmap = await createImageBitmap(file)
    const size = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    return size
  } catch {
    throw new PhotoError('unreadable', file.name)
  }
}

/** Validate and store one photo. Returns its metadata; caller attaches it to a character. */
export async function storePhoto(projectId: string, file: File): Promise<ReferenceImage> {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) throw new PhotoError('type', file.name)
  if (file.size > MAX_IMAGE_BYTES) throw new PhotoError('too-large', file.name)
  const { width, height } = await readDimensions(file)
  const meta: ReferenceImage = {
    id: newId(),
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    width,
    height,
    addedAt: new Date().toISOString(),
  }
  const record: ImageRecord = { id: meta.id, projectId, blob: file, createdAt: meta.addedAt }
  await transact([STORES.images], 'readwrite', (tx) => {
    tx.objectStore(STORES.images).put(record)
  })
  return meta
}

export async function getPhotoBlob(imageId: string): Promise<Blob | null> {
  const record = await transact<ImageRecord | undefined>([STORES.images], 'readonly', (tx) =>
    tx.objectStore(STORES.images).get(imageId),
  )
  return record?.blob ?? null
}

export async function deletePhotos(imageIds: string[]): Promise<void> {
  if (imageIds.length === 0) return
  await transact([STORES.images], 'readwrite', (tx) => {
    const store = tx.objectStore(STORES.images)
    imageIds.forEach((id) => store.delete(id))
  })
}

/**
 * Remove photo bytes no longer referenced by the project (e.g. if the tab
 * closed between storing a photo and saving the project). Safe to run on open.
 */
export async function pruneOrphanPhotos(project: BookProject): Promise<void> {
  const keep = referencedImageIds(project)
  const ids = await transact<IDBValidKey[]>([STORES.images], 'readonly', (tx) =>
    tx.objectStore(STORES.images).index('byProject').getAllKeys(IDBKeyRange.only(project.id)),
  )
  await deletePhotos(ids.map(String).filter((id) => !keep.has(id)))
}
