// One-off: real example images for the homepage (a fictional child and dog, not real customers).
// Usage: GOOGLE_API_KEY=... node scripts/make-home-samples.ts /tmp/home-samples   (5 images, about $0.70)
// Images already in the folder are kept, so a failed run can be resumed without paying twice.
import fs from 'node:fs/promises'
import path from 'node:path'
import { generateImage, type Img } from '../server/ai.ts'
import { STYLE } from '../server/prompts.ts'

const out = process.argv[2] ?? '/tmp/home-samples'
await fs.mkdir(out, { recursive: true })
const meter = { images: 0, judgeCalls: 0, textCalls: 0, usd: 0 }
const img = (data: Buffer): Img => ({ mime: 'image/jpeg', data })
const existing = (name: string) => fs.readFile(path.join(out, name)).catch(() => null)

async function make(name: string, prompt: string, refs: Img[], aspect: string): Promise<Buffer> {
  const have = await existing(name)
  if (have) return have
  const data = await generateImage(prompt, refs, aspect, meter)
  await fs.writeFile(path.join(out, name), data)
  console.log('saved', name, `$${meter.usd.toFixed(2)} so far`)
  return data
}

const PHOTO =
  'Candid smartphone photo, natural window light, real home background softly out of focus, realistic skin texture, no filters, no text. '

const kidPhoto = await make(
  'kid-photo.jpg',
  PHOTO +
    'A fictional 4-year-old girl with dark brown curly shoulder-length hair, a few freckles on her nose, brown eyes, a small gap between her front teeth, ' +
    'laughing, wearing a mustard-yellow t-shirt, sitting on a living-room sofa. Head and shoulders, looking at the camera.',
  [],
  '1:1',
)
const dogPhoto = await make(
  'dog-photo.jpg',
  PHOTO +
    'A fictional medium-size mixed-breed dog with chocolate-brown fur, a white patch on the chest, one floppy ear and one upright ear, ' +
    'tongue out, sitting on a wooden floor. Head and upper body, looking at the camera.',
  [],
  '1:1',
)

const portrait = (who: string) =>
  `Character portrait for a personalized children's picture book of THIS EXACT ${who} from the reference photo: ` +
  `head and shoulders, gentle happy expression, plain warm paper background. Keep every identifying detail (hair, face shape, marks, ears). ` +
  `Do not prettify or make generic. ${STYLE}`

const kidArt = await make('kid-art.jpg', portrait('child'), [img(kidPhoto)], '1:1')
const dogArt = await make('dog-art.jpg', portrait('dog'), [img(dogPhoto)], '1:1')

await make(
  'spread.jpg',
  "Page illustration for a children's picture book. Cast: exactly two characters, the girl (reference 1) and her dog (reference 2), " +
    'drawn exactly like their reference portraits. Scene: night in a small backyard garden; a tiny glowing fallen star lies in the grass ' +
    'between the flower pots; the girl in pajamas kneels and peeks at it with wonder, the dog sniffs it carefully with one ear up. ' +
    'Warm light from the house window, fireflies, deep blue sky. Wide landscape composition, full bodies, no other people. ' +
    STYLE,
  [img(kidArt), img(dogArt)],
  '4:3',
)
console.log(`done, $${meter.usd.toFixed(2)}`)
