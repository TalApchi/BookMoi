// 8-page trial book with automatic checking.
// Each page: generate with a strict cast list -> judge -> if it fails, try again (max 3) -> keep the best.
// Pages that never pass are flagged for human review.
// Usage: node experiments/likeness/book-v4.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadImage, generateImage, judgePage, verdict, stats } from './lib.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(DIR, 'out', 'v4');
const MAX_TRIES = 3;
const { style } = JSON.parse(await fs.readFile(path.join(DIR, 'scenes.json'), 'utf8'));
const f = (p) => path.join(DIR, p);

const refs = {
  gal: [
    await loadImage(f('out/v2/child/approved-front.jpg')),
    await loadImage(f('out/v2/child/approved-34.jpg')),
    await loadImage(f('photos/child/2.jpg')),
  ],
  apchi: [await loadImage(f('out/3-photos/sheets/pet.jpg')), await loadImage(f('photos/pet/2.jpg'))],
};
const desc = {
  gal:
    'Gal, a toddler boy: very round face, big chubby rosy cheeks, shoulder-length wavy honey-blond hair with lighter ends ' +
    'and a side-swept fringe, warm dark eyes, small button nose, wide joyful smile',
  apchi:
    'Apchi, a white Husky-type dog: all-white fluffy coat, upright pointed ears pink inside, LIVER-BROWN nose (not pink, not black), ' +
    'amber-brown eyes, fluffy tail, grey harness and pink collar',
};
const refLegend = {
  gal: 'two approved illustrations of Gal\'s face (match this face and drawing style) and one real photo of Gal for reference',
  apchi: 'Apchi\'s approved model sheet and one real photo of Apchi (note the liver-brown nose)',
};
const OUTFIT = 'blue-and-white striped t-shirt and red shorts';

const pages = [
  { id: 1, cast: ['gal', 'apchi'], scene: `Morning. Gal, in light blue pajamas, wakes up giggling in his bed while Apchi licks his cheek.` },
  { id: 2, cast: ['gal', 'apchi'], scene: `Gal, in a ${OUTFIT}, eats cereal at a kitchen table; Apchi sits beside the chair looking up hopefully.` },
  { id: 3, cast: ['gal', 'apchi'], scene: `Gal, in a yellow raincoat with the hood down, pulls on red rain boots at the front door; Apchi waits holding her leash in her mouth.` },
  { id: 4, cast: ['gal', 'apchi'], scene: `Gal, in a yellow raincoat with the hood down and red rain boots, jumps into a big puddle; Apchi splashes next to him. Rainy grey day.` },
  { id: 5, cast: ['gal'], scene: `Close-up: Gal, in a ${OUTFIT}, crouches and laughs at a small snail on a leaf. No dog in this picture.` },
  { id: 6, cast: ['apchi'], scene: `Apchi runs joyfully across a green field chasing a butterfly, ears up. No people in this picture.` },
  { id: 7, cast: ['gal', 'apchi'], scene: `Thunderstorm outside the window. Gal, in a ${OUTFIT}, looks a little scared and hugs Apchi under the kitchen table.` },
  { id: 8, cast: ['gal', 'apchi'], scene: `Night, soft moonlight. Gal, in light blue pajamas, sleeps peacefully in bed, Apchi curled up at the foot of the bed.` },
];

function prompt(page) {
  const lines = [];
  let n = 1;
  for (const c of page.cast) {
    const k = refs[c].length;
    lines.push(`Images ${n}-${n + k - 1}: ${refLegend[c]}.`);
    n += k;
  }
  return (
    `Illustrate page ${page.id} of a picture book. CAST: exactly ${page.cast.length === 1 ? 'one character' : `${page.cast.length} characters`} ` +
    `(${page.cast.map((c) => desc[c]).join('; ')}). NO other people or animals anywhere (no extra pets, no background people). ` +
    `${lines.join(' ')} Scene: ${page.scene} Identity must match the references exactly in every page, regardless of lighting, ` +
    `pose or expression: never change hair color, hair length, face shape or the dog's nose color. ${style}`
  );
}

await fs.mkdir(OUT, { recursive: true });
const report = [];
for (const page of pages) {
  const pageRefs = page.cast.flatMap((c) => refs[c]);
  const judgeRefs = Object.fromEntries(page.cast.map((c) => [c, refs[c].slice(0, 2)]));
  let best = null;
  const tries = [];
  for (let t = 1; t <= MAX_TRIES; t++) {
    const image = await generateImage(prompt(page), pageRefs);
    if (!image) {
      tries.push({ t, error: 'generation failed' });
      continue;
    }
    await fs.writeFile(path.join(OUT, `p${page.id}-try${t}.jpg`), Buffer.from(image.data, 'base64'));
    const j = await judgePage(image, judgeRefs, page.cast, desc);
    const v = verdict(j, page.cast);
    const score = Math.min(...page.cast.map((c) => j.scores?.[c] ?? 0)) - (v.extra?.length ? 5 : 0);
    tries.push({ t, pass: v.pass, scores: j.scores, extra: j.extra_characters, problems: j.problems });
    console.log(`page ${page.id} try ${t}: ${v.pass ? 'PASS' : 'FAIL'} ${JSON.stringify(j.scores)} ${j.problems ?? j.error ?? ''}`);
    if (!best || score > best.score) best = { t, score, pass: v.pass };
    if (v.pass) break;
  }
  if (best) {
    await fs.copyFile(path.join(OUT, `p${page.id}-try${best.t}.jpg`), path.join(OUT, `page${page.id}-final.jpg`));
  }
  report.push({ page: page.id, cast: page.cast, final: best, tries });
}
await fs.writeFile(path.join(OUT, 'report.json'), JSON.stringify({ report, stats }, null, 2));
const passedFirst = report.filter((r) => r.tries[0]?.pass).length;
const passed = report.filter((r) => r.final?.pass).length;
console.log(`\nPassed on first try: ${passedFirst}/8. Passed after retries: ${passed}/8. Images: ${stats.images} (~$${(stats.images * 0.134).toFixed(2)}), judge calls: ${stats.judgeCalls}, judge tokens: ${stats.judgeTokens}`);
