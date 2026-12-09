// Round 2 scenes: the child uses the faces the parent picked (front + three-quarter crops,
// plus the full sheet for body and outfit); the pet uses its 3-photo sheet.
// Usage: node experiments/likeness/scenes-v2.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const KEY = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
const MODEL = process.env.IMAGE_MODEL || 'gemini-3-pro-image';
const { style, scenes } = JSON.parse(await fs.readFile(path.join(DIR, 'scenes.json'), 'utf8'));
const OUT = path.join(DIR, 'out', 'v2', 'scenes');

const img = async (p) => ({
  type: 'image',
  mime_type: 'image/jpeg',
  data: (await fs.readFile(path.join(DIR, 'out', p))).toString('base64'),
});
const child = [
  await img('v2/child/approved-front.jpg'),
  await img('v2/child/approved-34.jpg'),
  await img('v2/child/4-face.jpg'),
];
const pet = [await img('3-photos/sheets/pet.jpg')];

const extra = [
  {
    id: '07-sad',
    characters: ['child', 'pet'],
    prompt: 'The child sits on the floor crying with real tears over a broken toy tower; the pet gently rests its head on his lap.',
  },
];
const run = [...scenes.filter((s) => !s.characters.includes('adult')), ...extra];

let ok = 0;
for (const s of run) {
  const refs = [];
  const legend = [];
  if (s.characters.includes('child')) {
    refs.push(...child);
    legend.push(
      'images 1-2 are the APPROVED face of the child (front and three-quarter) and image 3 is his model sheet for body, hair and outfit',
    );
  }
  if (s.characters.includes('pet')) {
    refs.push(...pet);
    legend.push(`image ${refs.length} is the pet's model sheet`);
  }
  const text =
    `Illustrate this picture-book page: ${s.prompt} ${legend.join('; ')}. ` +
    `The child's face must match the approved face exactly (face shape, chubby cheeks, eyes, nose, hair color and curls), ` +
    `while showing the emotion the scene asks for. The pet must match its sheet exactly. ${style}`;
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'x-goog-api-key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      input: [{ type: 'text', text }, ...refs],
      response_format: { type: 'image', aspect_ratio: '4:3', image_size: '2K' },
    }),
  });
  const json = await res.json().catch(() => ({}));
  const out = (json.steps ?? []).flatMap((st) => st.content ?? []).find((c) => c.type === 'image');
  if (res.ok && out) {
    await fs.mkdir(OUT, { recursive: true });
    await fs.writeFile(path.join(OUT, `${s.id}.jpg`), Buffer.from(out.data, 'base64'));
    ok++;
    console.log(`OK   ${s.id}`);
  } else {
    console.log(`FAIL ${s.id}: ${JSON.stringify(json.error ?? json).slice(0, 300)}`);
  }
}
console.log(`${ok} images, ~$${(ok * 0.134).toFixed(2)}`);
