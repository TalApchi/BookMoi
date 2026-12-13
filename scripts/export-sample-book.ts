// Copies a finished book from the server's data folder into the website as a public homepage sample.
// Usage: node scripts/export-sample-book.ts <data dir> <book id> <slug>
// The book stays exactly as the pipeline made it (text, niqqud, illustrations); only the images are resized for the web
// and order details are removed. Only for books of fictional characters, or real ones with written consent.
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import type { ServerBook, ServerPage } from '../src/shared/api.ts'

const [dataDir, id, slug] = process.argv.slice(2)
if (!dataDir || !id || !slug) throw new Error('usage: export-sample-book.ts <data dir> <book id> <slug>')
const src = path.join(dataDir, 'books', id)
const book = JSON.parse(await fs.readFile(path.join(src, 'book.json'), 'utf8')) as ServerBook
const out = path.join('public', 'samples', 'books', slug)
await fs.mkdir(out, { recursive: true })

const used = new Map<string, string>()
async function copy(imageId: string | null | undefined, width: number): Promise<string | null> {
  if (!imageId) return null
  if (used.has(imageId)) return used.get(imageId)!
  const name = `${used.size + 1}.jpg`
  used.set(imageId, name)
  const data = await sharp(await fs.readFile(path.join(src, 'images', imageId)))
    .resize(width, width, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer()
  await fs.writeFile(path.join(out, name), data)
  return name
}

async function page(p: ServerPage): Promise<ServerPage> {
  const imageId = await copy(p.illustration.imageId, 1400)
  return {
    ...p,
    illustration: { ...p.illustration, imageId, attempts: [], review: null, outdated: false, status: imageId ? 'ready' : 'failed' },
  }
}

const cover = book.cover ? await page(book.cover) : null
const pages: ServerPage[] = []
for (const p of book.pages) pages.push(await page(p))
const characters = []
for (const c of book.characters) {
  const photo = await copy(c.photoIds[0], 900)
  characters.push({ ...c, photoIds: photo ? [photo] : [], approvedImageId: await copy(c.approvedImageId, 900), candidates: [] })
}

const sample = {
  ...book,
  id: `sample-${slug}`,
  draftId: '',
  job: null,
  ideas: [],
  cover,
  pages,
  characters,
  // Marks the book as "ordered" so every page shows, like a paid book. No customer data.
  order: { number: 'דוגמה', placedAt: book.createdAt, status: 'shipped', payment: 'demo-no-charge', history: [] },
}
await fs.writeFile(path.join(out, 'book.json'), JSON.stringify(sample))
console.log(`${slug}: ${book.title}, ${used.size} images, made for $${book.costs.usd}`)
