// Round 3: two fixes for failed pages.
// A) Regenerate with a strict cast list ("only these characters") + original photos beside the approved faces.
// B) Repair a nearly-good page by editing: swap a drifted child back to the approved face, keep everything else.
// Usage: node experiments/likeness/fix-v3.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const KEY = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
const MODEL = process.env.IMAGE_MODEL || 'gemini-3-pro-image';
const { style } = JSON.parse(await fs.readFile(path.join(DIR, 'scenes.json'), 'utf8'));
const OUT = path.join(DIR, 'out', 'v3');
const img = async (p) => ({
  type: 'image',
  mime_type: 'image/jpeg',
  data: (await fs.readFile(path.join(DIR, p))).toString('base64'),
});

const face = [await img('out/v2/child/approved-front.jpg'), await img('out/v2/child/approved-34.jpg')];
const photo = await img('photos/child/2.jpg');
const pet = await img('out/3-photos/sheets/pet.jpg');
const LIKENESS =
  'The boy must be the SAME boy as in the approved face images: very round face, big chubby cheeks, ' +
  'shoulder-length wavy honey-blond hair with lighter ends and a side-swept fringe, same eyes and nose. ' +
  'Do not change his hair color, length or face shape, even in dim or warm light.';

const jobs = [
  {
    id: 'A-profile-strict',
    refs: [...face, photo],
    text:
      `Illustrate a picture-book page. CAST: exactly one character, the boy. No other people and NO animals anywhere. ` +
      `Image 1-2: his approved illustrated face. Image 3: a real photo of him for reference only. ` +
      `Scene: the boy, in a blue striped t-shirt and red shorts, seen from the side, looking at a butterfly on a flower in a sunny garden. ` +
      `${LIKENESS} ${style}`,
  },
  {
    id: 'A-night-strict',
    refs: [...face, photo, pet],
    text:
      `Illustrate a picture-book page. CAST: exactly two characters, the boy and his white dog. No other people or animals. ` +
      `Image 1-2: the boy's approved illustrated face. Image 3: a real photo of him for reference only. Image 4: the dog's model sheet. ` +
      `Scene: night time, the boy in striped pajamas sits in bed reading by a small lamp, the dog curled up at his feet. ` +
      `${LIKENESS} ${style}`,
  },
  {
    id: 'B-night-repair',
    refs: [await img('out/v2/scenes/04-night.jpg'), ...face],
    text:
      `Edit image 1. Keep EVERYTHING identical (composition, bed, lamp, dog, pajamas, colors, style) and change only the boy's ` +
      `head and hair so he is exactly the boy from images 2-3, with a calm, content expression while reading. ${LIKENESS}`,
  },
];

let ok = 0;
for (const j of jobs) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'x-goog-api-key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      input: [{ type: 'text', text: j.text }, ...j.refs],
      response_format: { type: 'image', aspect_ratio: '4:3', image_size: '2K' },
    }),
  });
  const json = await res.json().catch(() => ({}));
  const out = (json.steps ?? []).flatMap((st) => st.content ?? []).find((c) => c.type === 'image');
  if (res.ok && out) {
    await fs.mkdir(OUT, { recursive: true });
    await fs.writeFile(path.join(OUT, `${j.id}.jpg`), Buffer.from(out.data, 'base64'));
    ok++;
    console.log(`OK   ${j.id}`);
  } else {
    console.log(`FAIL ${j.id}: ${JSON.stringify(json.error ?? json).slice(0, 300)}`);
  }
}
console.log(`${ok} images, ~$${(ok * 0.134).toFixed(2)}`);
