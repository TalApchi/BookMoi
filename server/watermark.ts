/**
 * Preview protection: before payment the parent sees smaller images with a repeated "preview" mark,
 * so the free taste cannot simply be downloaded and printed elsewhere.
 * The font ships with the repo (DejaVu, free license) so the mark looks the same on any server.
 */
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const FONT = fileURLToPath(new URL('./assets/DejaVuSans-Bold.ttf', import.meta.url))
const PREVIEW_WIDTH = 1024

let tileCache: Promise<Buffer> | null = null

async function makeTile(): Promise<Buffer> {
  const label = await sharp({
    text: { text: '<span foreground="#4a3424">BookMoi · תצוגה מקדימה</span>', fontfile: FONT, font: 'DejaVu Sans Bold 30', rgba: true, dpi: 72 },
  })
    .png()
    .toBuffer()
  const m = await sharp(label).metadata()
  const tile = await sharp({ create: { width: m.width! + 120, height: m.height! + 110, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: label, left: 60, top: 55 }])
    .png()
    .toBuffer()
  const rotated = await sharp(tile).rotate(-24, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
  // Half-transparent: readable as a mark, the drawing still shows through.
  return sharp(rotated)
    .composite([{ input: Buffer.from([255, 255, 255, 95]), raw: { width: 1, height: 1, channels: 4 }, tile: true, blend: 'dest-in' }])
    .png()
    .toBuffer()
}

export async function watermark(image: Buffer): Promise<Buffer> {
  tileCache ??= makeTile()
  const tile = await tileCache
  const small = await sharp(image).resize({ width: PREVIEW_WIDTH, withoutEnlargement: true }).toBuffer()
  return sharp(small)
    .composite([{ input: tile, tile: true }])
    .jpeg({ quality: 78 })
    .toBuffer()
}
