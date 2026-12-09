// Likeness experiment for Nano Banana Pro (Gemini 3 Pro Image).
// Step 1: one character sheet per character from the parent's photos.
// Step 2: fixed test scenes that use ONLY the approved sheets as references.
// Usage: node experiments/likeness/run.mjs [sheets|scenes|all]
// PHOTO_COUNTS=1,3 (default) runs each variant: sheets from only the first N photos per character,
// so we learn how few photos a parent really needs. Output: out/<N>-photos/.
// Needs GOOGLE_API_KEY (or GEMINI_API_KEY). Photos go in photos/<child|adult|pet>/ (git-ignored).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const MODEL = process.env.IMAGE_MODEL || 'gemini-3-pro-image';
const KEY = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const PRICE_PER_IMAGE_USD = 0.134; // Nano Banana Pro, 1K/2K standard tier (Dec 2026)
const CHARACTERS = ['child', 'adult', 'pet'];
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

if (!KEY) {
  console.error('Missing GOOGLE_API_KEY');
  process.exit(1);
}
const { style, scenes } = JSON.parse(await fs.readFile(path.join(DIR, 'scenes.json'), 'utf8'));
const COUNTS = (process.env.PHOTO_COUNTS || '1,3').split(',').map(Number).filter((n) => n > 0);
const log = [];
let OUT = path.join(DIR, 'out');
let images = 0;

async function readImages(dir, max, baseName) {
  let names = [];
  try {
    names = await fs.readdir(dir);
  } catch {
    return [];
  }
  const files = names
    .filter((n) => MIME[path.extname(n).toLowerCase()])
    .filter((n) => !baseName || path.parse(n).name === baseName)
    .sort()
    .slice(0, max);
  return Promise.all(
    files.map(async (n) => ({
      type: 'image',
      mime_type: MIME[path.extname(n).toLowerCase()],
      data: (await fs.readFile(path.join(dir, n))).toString('base64'),
    })),
  );
}

function findImage(obj) {
  if (obj?.output_image?.data) return obj.output_image;
  for (const step of obj?.steps ?? []) {
    for (const c of step?.model_output?.content ?? step?.content ?? []) {
      if (c?.type === 'image' && c.data) return c;
    }
  }
  return null;
}

async function generate(name, text, refs, outFile, aspect = '4:3') {
  const body = {
    model: MODEL,
    input: [{ type: 'text', text }, ...refs],
    response_format: { type: 'image', aspect_ratio: aspect, image_size: '2K' },
  };
  const t0 = Date.now();
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'x-goog-api-key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  const img = findImage(json);
  const entry = { name, status: res.status, seconds: (Date.now() - t0) / 1000, ok: false };
  if (res.ok && img) {
    // The API returns JPEG or PNG; keep the base name, set the matching extension.
    const file = outFile.replace(/\.\w+$/, img.mime_type === 'image/png' ? '.png' : '.jpg');
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, Buffer.from(img.data, 'base64'));
    images++;
    entry.ok = true;
  } else {
    // Blocked or failed: keep the reason, false positives on child photos are part of the test.
    entry.error = JSON.stringify(json?.error ?? json).slice(0, 500);
  }
  log.push(entry);
  console.log(entry.ok ? `OK   ${name}` : `FAIL ${name}: ${entry.error}`);
}

async function sheets(n) {
  for (const c of CHARACTERS) {
    const refs = await readImages(path.join(DIR, 'photos', c), n);
    if (!refs.length) {
      console.log(`skip ${c}: no photos`);
      continue;
    }
    const who =
      c === 'pet'
        ? 'this exact animal (same breed, coat colors and markings)'
        : 'this exact person, dressed in simple colorful everyday clothes (t-shirt and shorts or pants)';
    await generate(
      `${n}p-sheet-${c}`,
      `Create a character reference sheet of ${who}, keeping them clearly recognizable from the photos ` +
        `(face shape, eyes, hair or fur, skin tone, distinctive features). Show front view, three-quarter view and side view ` +
        `on a plain cream background, full body, neutral expression. The SAME outfit and look in all three views. ${style}`,
      refs,
      path.join(OUT, 'sheets', `${c}.png`),
      '16:9',
    );
  }
}

async function scenesRun(n) {
  for (const s of scenes) {
    const refs = [];
    for (const c of s.characters) {
      const sheet = (await readImages(path.join(OUT, 'sheets'), 99, c))[0];
      if (sheet) {
        refs.push(sheet);
      } else {
        console.log(`skip ${s.id}: missing sheet for ${c}`);
        break;
      }
    }
    if (refs.length !== s.characters.length) continue;
    const legend = s.characters.map((c, i) => `reference image ${i + 1} is the ${c}`).join('; ');
    await generate(
      `${n}p-scene-${s.id}`,
      `Illustrate this picture-book page: ${s.prompt} The characters must look exactly like their reference sheets (${legend}). ` +
        `Keep faces, hair or fur, proportions and colors identical to the sheets. ${style}`,
      refs,
      path.join(OUT, 'scenes', `${s.id}.png`),
    );
  }
}

const mode = process.argv[2] || 'all';
async function photoCount(c) {
  return (await readImages(path.join(DIR, 'photos', c), 99)).length;
}
const maxHave = Math.max(...(await Promise.all(CHARACTERS.map(photoCount))));
for (const n of COUNTS) {
  // Skip a variant that would just repeat a smaller one (nobody has that many photos).
  if (n > 1 && n > maxHave && COUNTS.some((m) => m < n && m >= maxHave)) continue;
  OUT = path.join(DIR, 'out', `${n}-photos`);
  console.log(`\n=== ${n} photo(s) per character ===`);
  if (mode === 'sheets' || mode === 'all') await sheets(n);
  if (mode === 'scenes' || mode === 'all') await scenesRun(n);
}
await fs.mkdir(path.join(DIR, 'out'), { recursive: true });
await fs.writeFile(path.join(DIR, 'out', `log-${Date.now()}.json`), JSON.stringify(log, null, 2));
const failures = log.filter((l) => !l.ok).length;
console.log(`\n${images} images, ~$${(images * PRICE_PER_IMAGE_USD).toFixed(2)} (output only, estimate). Failures: ${failures}`);
