// Shared helpers for the likeness experiment: image generation (Nano Banana Pro)
// and an automatic page checker (a Gemini vision model acting as a strict judge).
import fs from 'node:fs/promises';

const KEY = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
const IMAGE_MODEL = process.env.IMAGE_MODEL || 'gemini-3-pro-image';
const JUDGE_MODEL = process.env.JUDGE_MODEL || 'gemini-3.1-pro-preview';
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export const stats = { images: 0, judgeCalls: 0, judgeTokens: 0 };

export async function loadImage(p) {
  const data = await fs.readFile(p);
  return { type: 'image', mime_type: p.endsWith('.png') ? 'image/png' : 'image/jpeg', data: data.toString('base64') };
}

export async function generateImage(text, refs, aspect = '4:3') {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`${BASE}/interactions`, {
      method: 'POST',
      headers: { 'x-goog-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: IMAGE_MODEL,
        input: [{ type: 'text', text }, ...refs],
        response_format: { type: 'image', aspect_ratio: aspect, image_size: '2K' },
      }),
    });
    const json = await res.json().catch(() => ({}));
    const out = (json.steps ?? []).flatMap((s) => s.content ?? []).find((c) => c.type === 'image');
    if (res.ok && out) {
      stats.images++;
      return { type: 'image', mime_type: out.mime_type || 'image/jpeg', data: out.data };
    }
    console.log(`  image attempt ${attempt} failed: ${JSON.stringify(json.error ?? json).slice(0, 200)}`);
  }
  return null;
}

// refsByName: { gal: [img, ...], apchi: [img] }; expected: names that must appear.
export async function judgePage(page, refsByName, expected, descriptions) {
  const parts = [];
  for (const [name, imgs] of Object.entries(refsByName)) {
    parts.push({ text: `Approved reference for "${name}" (${descriptions[name]}):` });
    for (const i of imgs) parts.push({ inline_data: { mime_type: i.mime_type, data: i.data } });
  }
  parts.push({ text: 'PAGE TO CHECK:' });
  parts.push({ inline_data: { mime_type: page.mime_type, data: page.data } });
  parts.push({
    text:
      `You are a strict quality checker for a personalized children's book. The page must contain exactly these ` +
      `characters: ${expected.join(', ')}, and NO other people or animals (birds and insects that are scenery are fine). ` +
      `For each expected character, score 1-10 how clearly it is the SAME character as its approved reference ` +
      `(for a person: face shape, cheeks, hair color, length and curls, eyes; for an animal: breed look, coat color, nose color, ears, tail, harness). ` +
      `Expression and pose may differ; identity must not. 10 = unmistakably the same, 7 = same character with small drift, ` +
      `4 or below = looks like a different character. Be harsh: a parent must instantly recognize their own child. ` +
      `Reply as JSON: {"scores": {"<name>": number}, "missing": [names], "extra_characters": [short descriptions], ` +
      `"problems": "one short sentence"}`,
  });
  const res = await fetch(`${BASE}/models/${JUDGE_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0 },
    }),
  });
  const json = await res.json().catch(() => ({}));
  stats.judgeCalls++;
  stats.judgeTokens += json.usageMetadata?.totalTokenCount ?? 0;
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed[0] : parsed;
  } catch {
    return { error: JSON.stringify(json.error ?? text).slice(0, 300) };
  }
}

export function verdict(j, expected, threshold = 7) {
  if (j.error) return { pass: false, reason: `judge error: ${j.error}` };
  const low = expected.filter((n) => (j.scores?.[n] ?? 0) < threshold);
  const extra = j.extra_characters ?? [];
  const missing = j.missing ?? [];
  const pass = !low.length && !extra.length && !missing.length;
  return { pass, low, extra, missing };
}
