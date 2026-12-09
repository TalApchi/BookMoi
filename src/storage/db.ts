/**
 * Minimal IndexedDB wrapper. Two stores:
 *  - projects: one record per book (text, settings, photo metadata)
 *  - images:   the photo bytes (Blob), indexed by projectId
 */
import { StorageError, toStorageError } from './errors'

const DB_NAME = 'bookmoi'
const DB_VERSION = 1

export const STORES = { projects: 'projects', images: 'images' } as const
export type StoreName = (typeof STORES)[keyof typeof STORES]

let dbPromise: Promise<IDBDatabase> | null = null

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new StorageError('unavailable'))
      return
    }
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION)
    } catch (error) {
      reject(toStorageError(error))
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORES.projects)) {
        db.createObjectStore(STORES.projects, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORES.images)) {
        const images = db.createObjectStore(STORES.images, { keyPath: 'id' })
        images.createIndex('byProject', 'projectId')
      }
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {
        db.close()
        dbPromise = null
      }
      resolve(db)
    }
    request.onerror = () => reject(toStorageError(request.error))
    request.onblocked = () => reject(new StorageError('blocked'))
  })
  dbPromise.catch(() => {
    dbPromise = null
  })
  return dbPromise
}

/**
 * Run work inside one transaction. Resolves only after the transaction
 * commits, so "saved" really means saved.
 */
export async function transact<T = undefined>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => IDBRequest<T> | void,
): Promise<T> {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    let tx: IDBTransaction
    try {
      tx = db.transaction(stores, mode)
    } catch (error) {
      reject(toStorageError(error))
      return
    }
    let request: IDBRequest<T> | void
    tx.oncomplete = () => resolve((request ? request.result : undefined) as T)
    tx.onerror = () => reject(toStorageError(tx.error))
    tx.onabort = () => reject(toStorageError(tx.error))
    try {
      request = work(tx)
    } catch (error) {
      try {
        tx.abort()
      } catch {
        /* already finished */
      }
      reject(toStorageError(error))
    }
  })
}

/** Ask the browser not to evict our data under storage pressure. Best effort. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist()
    }
  } catch {
    /* not supported; fine */
  }
}
