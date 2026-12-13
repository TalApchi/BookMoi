// One-off: "photos" of fictional people and pets for the homepage sample books (nobody real).
// Usage: GOOGLE_API_KEY=... node scripts/make-sample-photos.ts /tmp/sample-photos   (about $0.13 per photo)
// Photos already in the folder are kept, so a failed run can be resumed without paying twice.
import fs from 'node:fs/promises'
import path from 'node:path'
import { generateImage } from '../server/ai.ts'

const out = process.argv[2] ?? '/tmp/sample-photos'
await fs.mkdir(out, { recursive: true })
const meter = { images: 0, judgeCalls: 0, textCalls: 0, usd: 0 }

const PHOTO =
  'Candid smartphone photo, natural light, real everyday background softly out of focus, realistic skin texture, no filters, no text, no watermark. '

export const PHOTOS: Record<string, string> = {
  'itay.jpg':
    'A fictional 3-year-old Israeli boy with straight light-brown hair cut in a bowl shape, big round hazel eyes, chubby cheeks, ' +
    'a small scar-free face with a tiny mole under the left eye, grinning, wearing a red-and-navy striped t-shirt, in a kitchen. Head and shoulders, looking at the camera.',
  'itay-2.jpg':
    'The same fictional 3-year-old boy as described: straight light-brown bowl-cut hair, round hazel eyes, chubby cheeks, tiny mole under the left eye, ' +
    'red-and-navy striped t-shirt, standing in a park, full body, sneakers, slightly turned to the side, laughing.',
  'savta.jpg':
    'A fictional Israeli grandmother around 68 years old, short silver-white curly hair, round tortoiseshell glasses, warm wrinkles around the eyes, ' +
    'small gold hoop earrings, wearing a teal cardigan over a white blouse, smiling warmly in her living room with plants. Head and shoulders, looking at the camera.',
  'omer.jpg':
    'A fictional 5-year-old Israeli boy of Ethiopian heritage, short tightly curled black hair, dark brown skin, big dark eyes, a wide smile missing one front tooth, ' +
    'wearing a green hoodie, on a balcony. Head and shoulders, looking at the camera.',
  'pilpel.jpg':
    'A fictional young orange tabby cat with white paws (like socks), a white chin, green eyes and a slightly bent tip on the left ear, ' +
    'sitting on a windowsill. Head and upper body, looking at the camera.',
}

for (const [name, prompt] of Object.entries(PHOTOS)) {
  const file = path.join(out, name)
  if (await fs.stat(file).catch(() => null)) continue
  const data = await generateImage(PHOTO + prompt, [], '1:1', meter)
  await fs.writeFile(file, data)
  console.log('saved', name, `$${meter.usd.toFixed(2)} so far`)
}
console.log(`done, $${meter.usd.toFixed(2)}`)
