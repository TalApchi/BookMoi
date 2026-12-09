// Round 2 for a person whose likeness was weak: a written description of distinctive
// features + the photos' own expression, and several candidates for the parent to pick from.
// Usage: node experiments/likeness/child-v2.mjs [character=child] [candidates=4]
// Optional: photos/<character>/description.txt with a plain-English description of the face.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const KEY = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
const MODEL = process.env.IMAGE_MODEL || 'gemini-3-pro-image';
const [who = 'child', count = '4'] = process.argv.slice(2);
const { style } = JSON.parse(await fs.readFile(path.join(DIR, 'scenes.json'), 'utf8'));
const photoDir = path.join(DIR, 'photos', who);
const OUT = path.join(DIR, 'out', 'v2', who);

const files = (await fs.readdir(photoDir)).filter((n) => /\.(jpe?g|png|webp)$/i.test(n)).sort().slice(0, 4);
const refs = await Promise.all(
  files.map(async (n) => ({
    type: 'image',
    mime_type: /\.png$/i.test(n) ? 'image/png' : 'image/jpeg',
    data: (await fs.readFile(path.join(photoDir, n))).toString('base64'),
  })),
);
const description = await fs.readFile(path.join(photoDir, 'description.txt'), 'utf8').catch(() => '');

const variants = [
  {
    id: 'full',
    text:
      `Character reference sheet of THIS EXACT ${who} from the photos, as a picture-book character. ` +
      `Likeness is the top priority: a parent must instantly recognize their own ${who}. ` +
      `Copy the real face from the photos: face shape and proportions, cheeks, eye shape, spacing and color, eyebrows, nose, ` +
      `mouth and the way they smile, hair color, length, parting and curl pattern, skin tone. Do not prettify or make generic. ` +
      `${description} Show front view, three-quarter view and side view, full body, plain cream background, ` +
      `with the same happy smile as in the photos, same simple colorful everyday outfit in all views. ${style}`,
  },
  {
    id: 'face',
    text:
      `Character model sheet of THIS EXACT ${who} from the photos, as a picture-book character. ` +
      `Top row: three large head-and-shoulders portraits (front, three-quarter, side) that capture the real face precisely: ` +
      `face shape, cheeks, eye shape and color, eyebrows, nose, smile, hair color, length, parting and curls, skin tone. ` +
      `Bottom: one small full-body view in a simple colorful everyday outfit. Do not prettify or make generic. ` +
      `${description} Same happy smile as in the photos. Plain cream background. ${style}`,
  },
];

let ok = 0;
for (let i = 0; i < Number(count); i++) {
  const v = variants[i % variants.length];
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'x-goog-api-key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      input: [{ type: 'text', text: v.text }, ...refs],
      response_format: { type: 'image', aspect_ratio: '16:9', image_size: '2K' },
    }),
  });
  const json = await res.json().catch(() => ({}));
  const img = (json.steps ?? []).flatMap((s) => s.content ?? []).find((c) => c.type === 'image');
  if (res.ok && img) {
    await fs.mkdir(OUT, { recursive: true });
    await fs.writeFile(path.join(OUT, `${i + 1}-${v.id}.jpg`), Buffer.from(img.data, 'base64'));
    ok++;
    console.log(`OK   ${i + 1}-${v.id}`);
  } else {
    console.log(`FAIL ${i + 1}-${v.id}: ${JSON.stringify(json.error ?? json).slice(0, 300)}`);
  }
}
console.log(`${ok} images, ~$${(ok * 0.134).toFixed(2)}`);
