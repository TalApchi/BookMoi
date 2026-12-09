// Check the automatic judge on pages we already know are good or bad.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadImage, judgePage, verdict, stats } from './lib.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const p = (f) => path.join(DIR, 'out', f);
const refs = {
  gal: [await loadImage(p('v2/child/approved-front.jpg')), await loadImage(p('v2/child/approved-34.jpg'))],
  apchi: [await loadImage(p('3-photos/sheets/pet.jpg'))],
};
const desc = { gal: 'a toddler boy', apchi: 'a white dog' };
const cases = [
  ['v2/scenes/01-profile.jpg', ['gal'], 'BAD: invented brown puppy'],
  ['v2/scenes/04-night.jpg', ['gal', 'apchi'], 'BAD: different boy'],
  ['v2/scenes/03-running.jpg', ['gal', 'apchi'], 'GOOD'],
  ['v3/A-profile-strict.jpg', ['gal'], 'GOOD'],
  ['v3/B-night-repair.jpg', ['gal', 'apchi'], 'GOOD'],
];
for (const [f, expected, truth] of cases) {
  const r = { gal: refs.gal, ...(expected.includes('apchi') ? { apchi: refs.apchi } : {}) };
  const j = await judgePage(await loadImage(p(f)), r, expected, desc);
  const v = verdict(j, expected);
  console.log(`${v.pass ? 'PASS' : 'FAIL'}  (expected ${truth})  ${f}  ${JSON.stringify(j)}`);
}
console.log(stats);
