/**
 * Saving books on disk: one folder per book with book.json and an images/ folder.
 * Simple on purpose: no database to run. Writes to one book happen one at a time.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { ServerBook } from '../src/shared/api.ts'
import { config } from './config.ts'

const booksDir = () => path.join(config.dataDir, 'books')
const bookDir = (id: string) => path.join(booksDir(), safeId(id))

function safeId(id: string): string {
  if (!/^[a-zA-Z0-9-]{1,64}$/.test(id)) throw new NotFound()
  return id
}

export class NotFound extends Error {}

const locks = new Map<string, Promise<unknown>>()

async function writeAtomic(file: string, data: string | Buffer) {
  const tmp = `${file}.${randomUUID()}.tmp`
  await fs.writeFile(tmp, data)
  await fs.rename(tmp, file)
}

export async function createBook(book: ServerBook): Promise<void> {
  await fs.mkdir(path.join(bookDir(book.id), 'images'), { recursive: true })
  await writeAtomic(path.join(bookDir(book.id), 'book.json'), JSON.stringify(book, null, 1))
}

export async function getBook(id: string): Promise<ServerBook> {
  try {
    return JSON.parse(await fs.readFile(path.join(bookDir(id), 'book.json'), 'utf8')) as ServerBook
  } catch {
    throw new NotFound()
  }
}

/** Read-modify-write one book, never two at once for the same book. */
export function updateBook(id: string, change: (book: ServerBook) => void | ServerBook): Promise<ServerBook> {
  const prev = locks.get(id) ?? Promise.resolve()
  const next = prev.catch(() => undefined).then(async () => {
    const book = await getBook(id)
    const result = change(book) ?? book
    result.updatedAt = new Date().toISOString()
    await writeAtomic(path.join(bookDir(id), 'book.json'), JSON.stringify(result, null, 1))
    return result
  })
  locks.set(id, next)
  return next
}

export async function listBooks(): Promise<ServerBook[]> {
  let ids: string[] = []
  try {
    ids = await fs.readdir(booksDir())
  } catch {
    return []
  }
  const books = await Promise.all(ids.map((id) => getBook(id).catch(() => null)))
  return books.filter((b): b is ServerBook => b !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function saveImage(bookId: string, data: Buffer, ext: 'jpg' | 'png' = 'jpg'): Promise<string> {
  const id = `${randomUUID()}.${ext}`
  await writeAtomic(path.join(bookDir(bookId), 'images', id), data)
  return id
}

export async function readImage(bookId: string, imageId: string): Promise<Buffer> {
  if (!/^[a-zA-Z0-9-]+\.(jpg|png)$/.test(imageId)) throw new NotFound()
  try {
    return await fs.readFile(path.join(bookDir(bookId), 'images', imageId))
  } catch {
    throw new NotFound()
  }
}

/** Human-friendly running order number, e.g. BM-1003. */
export async function nextOrderNumber(): Promise<string> {
  const file = path.join(config.dataDir, 'order-counter.txt')
  const prev = locks.get('__orders') ?? Promise.resolve()
  const next = prev.catch(() => undefined).then(async () => {
    const n = Number(await fs.readFile(file, 'utf8').catch(() => '1000')) + 1
    await fs.mkdir(config.dataDir, { recursive: true })
    await writeAtomic(file, String(n))
    return `BM-${n}`
  })
  locks.set('__orders', next)
  return next
}
