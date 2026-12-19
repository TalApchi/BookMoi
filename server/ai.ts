/**
 * Talking to the AI models. Three jobs:
 *  - images:  Nano Banana Pro (Google) draws portraits and pages
 *  - vision:  a Gemini model describes the photos and checks each page (the "judge")
 *  - text:    Claude writes the Hebrew story (Gemini if no Claude key is set)
 * In "mock" mode nothing leaves the server: placeholder pictures and a canned story.
 */
import { randomUUID } from 'node:crypto'
import Anthropic from '@anthropic-ai/sdk'
import sharp from 'sharp'
import type { CostLog, JudgeResult } from '../src/shared/api.ts'
import { config } from './config.ts'

export interface Img {
  mime: string
  data: Buffer
}

const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta'
/** Gemini 3.1 Pro list prices per token (USD), used for the cost log. */
const GEMINI_IN = 2 / 1e6
const GEMINI_OUT = 12 / 1e6
/** Claude Opus 5.5 list prices per token (USD). */
const CLAUDE_IN = 4 / 1e6
const CLAUDE_OUT = 20 / 1e6

export class AiError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ---------------- images ----------------

export async function generateImage(prompt: string, refs: Img[], aspect: string, meter: CostLog): Promise<Buffer> {
  if (config.mode === 'mock') return mockImage(prompt, aspect, meter)
  let lastError = ''
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`${GOOGLE}/interactions`, {
      method: 'POST',
      headers: { 'x-goog-api-key': config.googleKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.imageModel,
        input: [
          { type: 'text', text: prompt },
          ...refs.map((r) => ({ type: 'image', mime_type: r.mime, data: r.data.toString('base64') })),
        ],
        response_format: { type: 'image', aspect_ratio: aspect, image_size: '2K' },
      }),
    })
    const json = (await res.json().catch(() => ({}))) as {
      steps?: { content?: { type: string; data?: string; mime_type?: string }[] }[]
      error?: unknown
    }
    const out = (json.steps ?? []).flatMap((s) => s.content ?? []).find((c) => c.type === 'image' && c.data)
    if (res.ok && out?.data) {
      meter.images++
      meter.usd += config.imagePriceUsd
      // Store as JPEG to keep files small.
      return sharp(Buffer.from(out.data, 'base64')).jpeg({ quality: 88 }).toBuffer()
    }
    lastError = JSON.stringify(json.error ?? json).slice(0, 300)
    console.warn(`image attempt ${attempt} failed: ${lastError}`)
    await sleep(1500 * attempt)
  }
  throw new AiError(`image generation failed: ${lastError}`)
}

// ---------------- images in a batch: same model and prompt, half price, ready within 24 hours ----------------
// Used only for the pages drawn after payment: Tal checks every book by hand anyway, so nobody waits on them.
// Google's Batch API takes generateContent requests; the model, prompt, reference images, size and aspect
// are exactly what generateImage sends, so the pictures are the same quality.

export interface ImageJob {
  key: string
  prompt: string
  refs: Img[]
  aspect: string
}

/** One batch submitted to Google, and which jobs (by key) are in it. */
export interface SubmittedBatch {
  name: string
  keys: string[]
  submittedAt: string
}

export type BatchCheck = { done: false } | { done: true; state: string; images: Map<string, Buffer | null> }

/** Google caps an inline batch at 20MB; stay well under it and split bigger books into several batches. */
const BATCH_MAX_BYTES = 18 * 1024 * 1024
const mockBatches = new Map<string, ImageJob[]>()

function batchRequest(j: ImageJob) {
  return {
    request: {
      contents: [{ role: 'user', parts: [{ text: j.prompt }, ...j.refs.map(imgPart)] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: j.aspect, imageSize: '2K' } },
    },
    metadata: { key: j.key },
  }
}

/**
 * Send jobs to Google's Batch API. Returns the batches that were accepted and the keys that were not
 * (the caller draws those the normal way, so a book is never stuck because batching failed).
 */
export async function submitImageBatch(jobs: ImageJob[], label: string): Promise<{ submitted: SubmittedBatch[]; failedKeys: string[] }> {
  const now = new Date().toISOString()
  if (config.mode === 'mock') {
    const name = `mock-batches/${randomUUID()}`
    mockBatches.set(name, jobs)
    return { submitted: [{ name, keys: jobs.map((j) => j.key), submittedAt: now }], failedKeys: [] }
  }
  const chunks: { requests: ReturnType<typeof batchRequest>[]; keys: string[]; bytes: number }[] = []
  for (const j of jobs) {
    const r = batchRequest(j)
    const bytes = JSON.stringify(r).length
    let last = chunks.at(-1)
    if (!last || (last.keys.length && last.bytes + bytes > BATCH_MAX_BYTES)) {
      last = { requests: [], keys: [], bytes: 0 }
      chunks.push(last)
    }
    last.requests.push(r)
    last.keys.push(j.key)
    last.bytes += bytes
  }
  const submitted: SubmittedBatch[] = []
  const failedKeys: string[] = []
  for (const chunk of chunks) {
    if (chunk.bytes > BATCH_MAX_BYTES) {
      failedKeys.push(...chunk.keys)
      continue
    }
    const res = await fetch(`${GOOGLE}/models/${config.imageModel}:batchGenerateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': config.googleKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ batch: { displayName: label, inputConfig: { requests: { requests: chunk.requests } } } }),
    }).catch(() => null)
    const json = (await res?.json().catch(() => ({}))) as { name?: string; error?: unknown } | undefined
    if (res?.ok && json?.name) submitted.push({ name: json.name, keys: chunk.keys, submittedAt: now })
    else {
      console.warn(`image batch submit failed: ${JSON.stringify(json?.error ?? json ?? 'no response').slice(0, 300)}`)
      failedKeys.push(...chunk.keys)
    }
  }
  return { submitted, failedKeys }
}

type BatchPart = { thought?: boolean; inlineData?: { data?: string }; inline_data?: { data?: string } }
type InlinedResponse = {
  metadata?: { key?: string }
  response?: { candidates?: { content?: { parts?: BatchPart[] } }[] }
  error?: unknown
}

/** Ask Google whether a batch is finished. A finished batch returns every key: its picture, or null if that one failed. */
export async function checkImageBatch(batch: SubmittedBatch, meter: CostLog): Promise<BatchCheck> {
  if (config.mode === 'mock') {
    const jobs = mockBatches.get(batch.name)
    const images = new Map<string, Buffer | null>(batch.keys.map((k) => [k, null]))
    for (const j of jobs ?? []) images.set(j.key, await mockImage(j.prompt, j.aspect, meter))
    mockBatches.delete(batch.name)
    return { done: true, state: jobs ? 'BATCH_STATE_SUCCEEDED' : 'BATCH_STATE_EXPIRED', images }
  }
  const res = await fetch(`${GOOGLE}/${batch.name}`, { headers: { 'x-goog-api-key': config.googleKey } }).catch(() => null)
  if (!res) return { done: false }
  const json = (await res.json().catch(() => ({}))) as {
    done?: boolean
    state?: string
    metadata?: { state?: string; output?: { inlinedResponses?: { inlinedResponses?: InlinedResponse[] } } }
    response?: { output?: { inlinedResponses?: { inlinedResponses?: InlinedResponse[] } }; inlinedResponses?: { inlinedResponses?: InlinedResponse[] } }
    dest?: { inlinedResponses?: InlinedResponse[] }
  }
  const images = new Map<string, Buffer | null>(batch.keys.map((k) => [k, null]))
  // A batch Google no longer knows is gone for good; any other server error is worth asking again later.
  if (res.status === 404) return { done: true, state: 'NOT_FOUND', images }
  if (!res.ok) return { done: false }
  const state = json.metadata?.state ?? json.state ?? (json.done ? 'BATCH_STATE_SUCCEEDED' : '')
  if (!/SUCCEEDED|FAILED|CANCELLED|EXPIRED/.test(state)) return { done: false }
  const list =
    json.metadata?.output?.inlinedResponses?.inlinedResponses ??
    json.response?.output?.inlinedResponses?.inlinedResponses ??
    json.response?.inlinedResponses?.inlinedResponses ??
    json.dest?.inlinedResponses ??
    []
  for (const [i, item] of list.entries()) {
    const key = item.metadata?.key ?? batch.keys[i]
    // The model may send draft ("thought") pictures first; the last real one is the answer.
    const data = (item.response?.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.inlineData?.data ?? p.inline_data?.data)
      .filter(Boolean)
      .at(-1)
    if (!key || !images.has(key) || !data) continue
    meter.images++
    meter.usd += config.imagePriceUsd * config.batchPriceFactor
    images.set(key, await sharp(Buffer.from(data, 'base64')).jpeg({ quality: 88 }).toBuffer())
  }
  return { done: true, state, images }
}

// ---------------- vision (Gemini generateContent) ----------------

type Part = { text: string } | { inline_data: { mime_type: string; data: string } }
const imgPart = (i: Img): Part => ({ inline_data: { mime_type: i.mime, data: i.data.toString('base64') } })

async function geminiJson<T>(model: string, parts: Part[], meter: CostLog, kind: 'judge' | 'text'): Promise<T> {
  let lastError = ''
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`${GOOGLE}/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': config.googleKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: kind === 'judge' ? 0 : 0.9 },
      }),
    })
    const json = (await res.json().catch(() => ({}))) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[]
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }
      error?: unknown
    }
    const u = json.usageMetadata
    if (u) meter.usd += (u.promptTokenCount ?? 0) * GEMINI_IN + ((u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)) * GEMINI_OUT
    if (kind === 'judge') meter.judgeCalls++
    else meter.textCalls++
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
    try {
      const parsed = JSON.parse(text)
      return (Array.isArray(parsed) && kind === 'judge' ? parsed[0] : parsed) as T
    } catch {
      lastError = JSON.stringify(json.error ?? text).slice(0, 300)
      console.warn(`gemini ${kind} attempt ${attempt} failed: ${lastError}`)
      await sleep(1500 * attempt)
    }
  }
  throw new AiError(`gemini ${kind} failed: ${lastError}`)
}

/** Plain-English description of a character from the parent's photos (used in every drawing prompt). */
export async function describeCharacter(
  photos: Img[],
  info: { kind: string; notes: string; features: string[] },
  meter: CostLog,
): Promise<string> {
  if (config.mode === 'mock') {
    await sleep(config.mockDelayMs)
    return `A ${info.kind} (mock description).`
  }
  const result = await geminiJson<{ description: string }>(
    config.visionModel,
    [
      ...photos.map(imgPart),
      {
        text:
          `These are photos of one ${info.kind} who will be the character of a personalized children's picture book. ` +
          `Write one dense English paragraph (60-90 words) describing ONLY stable visual identity an illustrator must keep: ` +
          (info.kind === 'pet'
            ? 'species and breed look, size, coat colors and pattern, nose color, eye color, ear shape, tail, any collar or harness. '
            : 'approximate age, face shape, cheeks, skin tone, eye color and shape, eyebrows, nose, smile, hair color, length, texture, parting and fringe, glasses or other features. ') +
          `Do not describe clothing, background or mood. ` +
          (info.features.length ? `The parent says these must never change: ${info.features.join('; ')}. Include them. ` : '') +
          (info.notes ? `Parent's notes (may be Hebrew): ${info.notes}. ` : '') +
          `Reply as JSON: {"description": "..."}`,
      },
    ],
    meter,
    'text',
  )
  return result.description
}

/**
 * The automatic page checker. refs: approved images per character key.
 * Scores each expected character 1-10 for likeness and flags extra people/animals.
 */
export async function judgePage(
  page: Img,
  refs: { key: string; description: string; images: Img[] }[],
  meter: CostLog,
): Promise<JudgeResult> {
  const keys = refs.map((r) => r.key)
  if (config.mode === 'mock') {
    await sleep(config.mockDelayMs / 2)
    return { scores: Object.fromEntries(keys.map((k) => [k, 8])), missing: [], extra: [], problems: '', pass: true }
  }
  const parts: Part[] = []
  for (const r of refs) {
    parts.push({ text: `Approved reference for "${r.key}" (${r.description}):` })
    r.images.forEach((i) => parts.push(imgPart(i)))
  }
  parts.push({ text: 'PAGE TO CHECK:' }, imgPart(page))
  parts.push({
    text:
      `You are a strict quality checker for a personalized children's book. The page must contain exactly these ` +
      `characters: ${keys.join(', ')}, and NO other people or animals (birds and insects that are scenery are fine). ` +
      `For each expected character, score 1-10 how clearly it is the SAME character as its approved reference ` +
      `(for a person: face shape, cheeks, hair color, length and curls, eyes; for an animal: breed look, coat color, nose color, ears, tail, harness). ` +
      `Expression and pose may differ; identity must not. 10 = unmistakably the same, 7 = same character with small drift, ` +
      `4 or below = looks like a different character. Be harsh: a parent must instantly recognize their own child. ` +
      `Also flag any letters or text drawn in the image as a problem. ` +
      `Reply as JSON: {"scores": {"<name>": number}, "missing": [names], "extra_characters": [short descriptions], ` +
      `"problems": "one short sentence"}`,
  })
  try {
    const j = await geminiJson<{ scores?: Record<string, number>; missing?: string[]; extra_characters?: string[]; problems?: string }>(
      config.visionModel,
      parts,
      meter,
      'judge',
    )
    const scores = j.scores ?? {}
    const missing = j.missing ?? []
    const extra = j.extra_characters ?? []
    const low = keys.filter((k) => (scores[k] ?? 0) < config.judgeThreshold)
    return { scores, missing, extra, problems: j.problems ?? '', pass: !low.length && !missing.length && !extra.length }
  } catch (e) {
    return { scores: {}, missing: [], extra: [], problems: '', pass: false, error: String((e as Error).message) }
  }
}

// ---------------- text (story) ----------------

let anthropic: Anthropic | null = null

/**
 * Ask for JSON that matches `schema`. Claude when a key is set (structured output),
 * otherwise Gemini. `mock` is returned as-is in mock mode.
 */
export async function textJson<T>(system: string, prompt: string, schema: object, meter: CostLog, mock: () => T): Promise<T> {
  if (config.mode === 'mock') {
    await sleep(config.mockDelayMs)
    meter.textCalls++
    return mock()
  }
  if (config.anthropicKey) {
    anthropic ??= new Anthropic({ apiKey: config.anthropicKey })
    const params = {
      model: config.claudeModel,
      max_tokens: 32000,
      system,
      output_config: { effort: 'high' as const, format: { type: 'json_schema' as const, schema } },
      messages: [{ role: 'user' as const, content: prompt }],
    }
    const stream = anthropic.messages.stream(params as Anthropic.MessageStreamParams)
    const message = await stream.finalMessage()
    meter.textCalls++
    meter.usd += message.usage.input_tokens * CLAUDE_IN + message.usage.output_tokens * CLAUDE_OUT
    if (message.stop_reason === 'refusal') throw new AiError('the story model declined this request')
    if (message.stop_reason === 'max_tokens') throw new AiError('the story was cut off (too long)')
    const text = message.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
    return JSON.parse(text) as T
  }
  return geminiJson<T>(
    config.geminiTextModel,
    [{ text: `${system}\n\n${prompt}\n\nReply with JSON only, matching this JSON schema:\n${JSON.stringify(schema)}` }],
    meter,
    'text',
  )
}

export function textProvider(): string {
  if (config.mode === 'mock') return 'mock'
  return config.anthropicKey ? `Claude (${config.claudeModel})` : `Gemini (${config.geminiTextModel})`
}

// ---------------- mock pictures ----------------

const MOCK_COLORS = ['#efa25b', '#7fb8ae', '#c9a27e', '#b7c7a3', '#e6b8a2', '#a9c4d0']

async function mockImage(prompt: string, aspect: string, meter: CostLog): Promise<Buffer> {
  await sleep(config.mockDelayMs)
  meter.images++
  const [w, h] = aspect === '1:1' ? [800, 800] : [1024, 768]
  const color = MOCK_COLORS[Math.abs(hash(prompt)) % MOCK_COLORS.length]
  const isGrid = prompt.includes('2x2 grid')
  const label = (prompt.match(/MOCKLABEL\[(.*?)\]/)?.[1] ?? 'איור לדוגמה').replace(/[<&>]/g, '')
  const cells = isGrid
    ? [0, 1, 2, 3]
        .map((i) => {
          const x = (i % 2) * (w / 2) + 20
          const y = Math.floor(i / 2) * (h / 2) + 20
          return `<rect x="${x}" y="${y}" width="${w / 2 - 40}" height="${h / 2 - 40}" rx="40" fill="${MOCK_COLORS[(i + 2) % 6]}"/>
            <circle cx="${x + w / 4 - 20}" cy="${y + h / 4 - 40}" r="${w / 10}" fill="#fffdf7" opacity=".85"/>
            <text x="${x + w / 4 - 20}" y="${y + h / 2 - 80}" font-size="36" text-anchor="middle" fill="#2e2a26" font-family="sans-serif">${i + 1}</text>`
        })
        .join('')
    : `<circle cx="${w * 0.3}" cy="${h * 0.55}" r="${h * 0.18}" fill="#fffdf7" opacity=".8"/>
       <circle cx="${w * 0.65}" cy="${h * 0.6}" r="${h * 0.12}" fill="#5b3b2a" opacity=".35"/>
       <text x="${w / 2}" y="${h * 0.18}" font-size="44" text-anchor="middle" fill="#2e2a26" font-family="sans-serif">${label}</text>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${color}"/>${cells}</svg>`
  return sharp(Buffer.from(svg)).jpeg({ quality: 80 }).toBuffer()
}

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return h
}
