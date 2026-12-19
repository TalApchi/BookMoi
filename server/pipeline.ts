/**
 * The book-making pipeline. Each long step runs as a background "job" on the
 * book; the website polls the book and shows progress.
 *
 *   1. portraits  describe each character from the photos, draw 4 portrait options
 *   2. (parent approves one portrait per character)
 *   3. ideas      optional: 3 story directions to pick from
 *   4. story      write the Hebrew story with niqqud + English scene notes
 *   5. illustrate draw every page; the judge checks likeness and extra characters,
 *                 a failed page is redrawn (up to MAX_TRIES) and the best try is kept
 *   6. rewrite    a text edit on one page, optionally rewriting the rest of the plot
 */
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import type { CostLog, ImageBatchState, Job, JudgeResult, ServerBook, ServerCharacter, ServerPage, StoryIdea } from '../src/shared/api.ts'
import { isPaid } from '../src/shared/api.ts'
import { checkImageBatch, describeCharacter, generateImage, judgePage, submitImageBatch, textJson, type Img } from './ai.ts'
import { config } from './config.ts'
import * as P from './prompts.ts'
import { getBook, listBooks, readImage, saveImage, updateBook } from './store.ts'

export class Busy extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const emptyMeter = (): CostLog => ({ images: 0, judgeCalls: 0, textCalls: 0, usd: 0 })

function addCosts(book: ServerBook, m: CostLog) {
  book.costs.images += m.images
  book.costs.judgeCalls += m.judgeCalls
  book.costs.textCalls += m.textCalls
  book.costs.usd = Math.round((book.costs.usd + m.usd) * 1000) / 1000
}

/** Flush a meter into the book's cost log (and reset it). */
async function charge(bookId: string, m: CostLog) {
  const copy = { ...m }
  Object.assign(m, emptyMeter())
  if (copy.images || copy.judgeCalls || copy.textCalls) await updateBook(bookId, (b) => addCosts(b, copy))
}

const running = new Set<string>()

/**
 * Start a background job unless one is already running on this book.
 * `work` gets a progress callback; errors end the job as "failed" with a Hebrew message.
 */
async function startJob(
  bookId: string,
  kind: Job['kind'],
  message: string,
  total: number,
  work: (progress: (done: number, message?: string) => Promise<void>) => Promise<void>,
  prepare?: (book: ServerBook) => void,
): Promise<ServerBook> {
  if (running.has(bookId)) throw new Busy()
  running.add(bookId)
  const book = await updateBook(bookId, (b) => {
    b.job = { kind, status: 'running', message, done: 0, total, startedAt: new Date().toISOString(), error: null }
    prepare?.(b)
  }).catch((e) => {
    running.delete(bookId)
    throw e
  })
  const progress = async (done: number, msg?: string) => {
    await updateBook(bookId, (b) => {
      if (b.job) {
        b.job.done = done
        if (msg) b.job.message = msg
      }
    })
  }
  void (async () => {
    try {
      await work(progress)
      await updateBook(bookId, (b) => {
        if (b.job) b.job.status = 'done'
      })
    } catch (e) {
      console.error(`job ${kind} on ${bookId} failed:`, e)
      await updateBook(bookId, (b) => {
        if (b.job) {
          b.job.status = 'failed'
          b.job.error = 'משהו השתבש בדרך. אפשר לנסות שוב.'
        }
      }).catch(() => undefined)
    } finally {
      running.delete(bookId)
    }
  })()
  return book
}

/**
 * After a restart nothing is running: mark interrupted work as failed so it can be retried.
 * Paid pages waiting at Google's Batch API are already paid for, so those books go back to waiting for them.
 */
export async function recoverInterrupted() {
  for (const b of await listBooks()) {
    if (b.imageBatch?.pending.length) {
      await resumePaidPages(b).catch((e) => console.error(`could not resume image batch on ${b.id}`, e))
      continue
    }
    const stuck =
      b.job?.status === 'running' ||
      b.characters.some((c) => c.status === 'generating') ||
      [b.cover, ...b.pages].some((p) => p?.illustration.status === 'generating')
    if (!stuck) continue
    await updateBook(b.id, (book) => {
      if (book.job?.status === 'running') {
        book.job.status = 'failed'
        book.job.error = 'השרת הופעל מחדש באמצע העבודה. אפשר לנסות שוב.'
      }
      book.characters.forEach((c) => {
        if (c.status === 'generating') {
          c.status = 'failed'
          c.error = 'נקטע באמצע'
        }
      })
      for (const p of [book.cover, ...book.pages]) {
        if (p?.illustration.status === 'generating') p.illustration.status = 'failed'
      }
    })
  }
}

async function loadImg(bookId: string, imageId: string): Promise<Img> {
  return { mime: imageId.endsWith('.png') ? 'image/png' : 'image/jpeg', data: await readImage(bookId, imageId) }
}

// ---------------- 1. portraits ----------------

export function startPortraits(bookId: string, characterIds: string[], feedback?: string): Promise<ServerBook> {
  return startJob(
    bookId,
    'portraits',
    'מציירים אפשרויות לדמויות',
    characterIds.length,
    async (progress) => {
      let done = 0
      const meter = emptyMeter()
      await Promise.all(
        characterIds.map(async (cid) => {
          try {
            await makePortraits(bookId, cid, meter)
          } catch (e) {
            console.error('portraits failed', e)
            await updateBook(bookId, (b) => {
              const c = b.characters.find((x) => x.id === cid)
              if (c) {
                c.status = 'failed'
                c.error = 'לא הצלחנו לצייר את הדמות. אפשר לנסות שוב.'
              }
            })
          }
          await charge(bookId, meter)
          await progress(++done)
        }),
      )
    },
    (b) => {
      for (const c of b.characters) {
        if (!characterIds.includes(c.id)) continue
        c.status = 'generating'
        c.error = null
        c.approvedImageId = null
        if (feedback !== undefined) c.feedback = feedback
      }
      b.stage = 'characters'
    },
  )
}

async function makePortraits(bookId: string, cid: string, meter: CostLog) {
  let book = await getBook(bookId)
  let c = book.characters.find((x) => x.id === cid)!
  const photos = await Promise.all(c.photoIds.slice(0, 3).map((id) => loadImg(bookId, id)))
  if (!c.description) {
    const description = await describeCharacter(
      photos,
      { kind: P.kindEn(c), notes: c.appearanceNotes, features: c.identifyingFeatures },
      meter,
    )
    book = await updateBook(bookId, (b) => {
      b.characters.find((x) => x.id === cid)!.description = description
    })
    c = book.characters.find((x) => x.id === cid)!
  }
  const grid = await generateImage(P.portraitGridPrompt(c, photos.length), photos.slice(0, 2), '1:1', meter)
  const crops = await cropGrid(grid)
  const ids = await Promise.all(crops.map((buf) => saveImage(bookId, buf)))
  await updateBook(bookId, (b) => {
    const ch = b.characters.find((x) => x.id === cid)!
    ch.candidates = ids.map((imageId) => ({ imageId }))
    ch.rounds++
    ch.status = 'ready'
  })
}

/** Cut a 2x2 grid image into its four panels (a small inset drops the gutters). */
async function cropGrid(image: Buffer): Promise<Buffer[]> {
  const { width = 0, height = 0 } = await sharp(image).metadata()
  const w = Math.floor(width / 2)
  const h = Math.floor(height / 2)
  const inset = Math.round(Math.min(w, h) * 0.035)
  return Promise.all(
    [0, 1, 2, 3].map((i) =>
      sharp(image)
        .extract({
          left: (i % 2) * w + inset,
          top: Math.floor(i / 2) * h + inset,
          width: w - 2 * inset,
          height: h - 2 * inset,
        })
        .jpeg({ quality: 90 })
        .toBuffer(),
    ),
  )
}

export async function approvePortrait(bookId: string, cid: string, imageId: string): Promise<ServerBook> {
  return updateBook(bookId, (b) => {
    const c = b.characters.find((x) => x.id === cid)
    if (!c || !c.candidates.some((x) => x.imageId === imageId)) throw new Error('bad candidate')
    c.approvedImageId = imageId
    c.status = 'approved'
    if (b.characters.every((x) => x.status === 'approved') && b.stage === 'characters') b.stage = 'story'
  })
}

// ---------------- variety ----------------

/** Short notes about earlier books with the same main character, so a new book does not repeat them. */
async function earlierBooks(book: ServerBook): Promise<string[]> {
  const hero = book.characters.find((c) => c.role === 'protagonist')?.name
  if (!hero) return []
  return (await listBooks())
    .filter((b) => b.id !== book.id && b.title && b.characters.some((c) => c.role === 'protagonist' && c.name === hero))
    .slice(0, 6)
    .map((b) => `"${b.title}" (${b.world || 'setting unknown'}: ${b.pages.map((p) => p.plainText).join(' ').slice(0, 160)}...)`)
}

/** Earlier settings of the same hero, to draw a new one. */
export async function worldsUsed(heroName: string): Promise<string[]> {
  return (await listBooks()).filter((b) => b.characters.some((c) => c.role === 'protagonist' && c.name === heroName)).map((b) => b.world ?? '')
}

// ---------------- 3. ideas ----------------

export function startIdeas(bookId: string): Promise<ServerBook> {
  return startJob(bookId, 'ideas', 'חושבים על כיווני סיפור', 1, async (progress) => {
    const book = await getBook(bookId)
    const meter = emptyMeter()
    const out = await textJson<{ ideas: StoryIdea[] }>(P.storySystem(book), P.ideasPrompt(book, await earlierBooks(book)), P.ideasSchema, meter, () => ({
      ideas: [
        { title: 'הרפתקה בגינה', summary: `${book.characters[0].name} יוצא לחפש משהו שאבד, ומגלה בדרך חבר חדש.` },
        { title: 'הלילה שבו הירח נעלם', summary: `${book.characters[0].name} מחפשים את הירח בכל הבית, ומוצאים אותו במקום הכי מפתיע.` },
        { title: 'מסיבת הפתעה', summary: `כולם מתכוננים למסיבה סודית, ורק ${book.characters[0].name} לא יודע למי היא.` },
      ],
    }))
    await updateBook(bookId, (b) => {
      b.ideas = out.ideas.slice(0, 4)
      addCosts(b, meter)
    })
    await progress(1)
  })
}

// ---------------- 4 + 5. story, then illustrations ----------------

const newIllustration = () => ({
  status: 'pending' as const,
  imageId: null,
  attempts: [],
  outdated: false,
  review: null,
  error: null,
})

/** Map names the story model used back to character ids. */
function castIds(book: ServerBook, names: string[]): string[] {
  const ids = book.characters.filter((c) => names.some((n) => n.includes(c.name) || c.name.includes(n.trim()))).map((c) => c.id)
  return ids.length ? ids : [book.characters[0].id]
}

export function startStory(bookId: string, direction: string, notes: string): Promise<ServerBook> {
  return startJob(
    bookId,
    'story',
    'כותבים את הסיפור',
    config.previewPages + 3,
    async (progress) => {
      const book = await getBook(bookId)
      const meter = emptyMeter()
      // Text models sometimes write a shorter book than asked: check the count and ask again (at most twice).
      const prompt = P.storyPrompt(book, config.bookPages, direction, notes, await earlierBooks(book))
      let out = await textJson<P.StoryOut>(P.storySystem(book), prompt, P.storySchema, meter, () => mockStory(book))
      for (let retry = 1; retry <= 2 && out.pages.length < config.bookPages; retry++) {
        console.warn(`story has ${out.pages.length} pages instead of ${config.bookPages}, asking again (${retry})`)
        out = await textJson<P.StoryOut>(
          P.storySystem(book),
          prompt +
            `\n\nIMPORTANT: your previous answer had only ${out.pages.length} pages. The "pages" array MUST contain exactly ${config.bookPages} items, ` +
            `one per spread. Spread the plot over all ${config.bookPages} spreads; do not merge spreads.`,
          P.storySchema,
          meter,
          () => mockStory(book),
        )
      }
      if (out.pages.length > config.bookPages) out.pages = out.pages.slice(0, config.bookPages)
      await updateBook(bookId, (b) => {
        b.title = out.title
        b.titleVocalized = b.vocalized ? out.title_niqqud : out.title
        b.outfits = {}
        for (const c of b.characters) {
          const o = out.outfits.find((x) => x.character.includes(c.name) || c.name.includes(x.character))
          b.outfits[c.id] = c.clothing === 'keep-reference' ? 'the same outfit as in the reference photo' : (o?.outfit_en ?? '')
        }
        b.cover = {
          id: randomUUID(),
          number: 0,
          text: b.titleVocalized,
          plainText: out.title,
          scene: out.cover_scene_en,
          cast: b.characters.map((c) => c.id),
          extras: '',
          illustration: newIllustration(),
        }
        b.pages = out.pages.map((p, i) => ({
          id: randomUUID(),
          number: i + 1,
          text: b.vocalized ? p.text_niqqud : p.text,
          plainText: p.text,
          scene: p.scene_en,
          cast: castIds(b, p.characters),
          extras: p.extras ?? '',
          illustration: newIllustration(),
        }))
        b.stage = 'illustrating'
        addCosts(b, meter)
      })
      const fresh = await getBook(bookId)
      // Before payment only the cover and the first pages are drawn; the rest waits for the order.
      const pages = isPaid(fresh) ? fresh.pages : fresh.pages.slice(0, config.previewPages)
      await updateBook(bookId, (b) => {
        if (b.job) b.job.total = pages.length + 2
      })
      await progress(1, 'מציירים את הכריכה ואת העמודים הראשונים')
      await illustrate(bookId, [fresh.cover!.id, ...pages.map((p) => p.id)], (n) => progress(1 + n))
      await updateBook(bookId, (b) => {
        if (b.stage === 'illustrating') b.stage = 'review'
      })
    },
    (b) => {
      b.stage = 'writing'
    },
  )
}

export function startIllustrate(bookId: string, pageIds: string[], note: string): Promise<ServerBook> {
  return startJob(
    bookId,
    'illustrate',
    pageIds.length === 1 ? 'מציירים מחדש' : 'מציירים את העמודים',
    pageIds.length,
    async (progress) => {
      await illustrate(bookId, pageIds, progress, note)
    },
    (b) => {
      for (const p of allPages(b)) if (pageIds.includes(p.id)) p.illustration.status = 'pending'
    },
  )
}

const allPages = (b: ServerBook): ServerPage[] => (b.cover ? [b.cover, ...b.pages] : b.pages)

async function illustrate(bookId: string, pageIds: string[], progress: (done: number) => Promise<void>, note = '') {
  const queue = [...pageIds]
  let done = 0
  const worker = async () => {
    while (queue.length) {
      const pid = queue.shift()!
      await illustrateOne(bookId, pid, note).catch(async (e) => {
        console.error('page failed', e)
        await failPage(bookId, pid)
      })
      await progress(++done)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, config.parallel) }, worker))
}

/** Everything needed to draw one page and judge the result. */
interface PageWork {
  pageId: string
  prompt: string
  refs: Img[]
  judgeRefs: { key: string; description: string; images: Img[] }[]
  castNames: string[]
  extras: string
  aspect: string
}

/** Mark the page as being drawn and gather its prompt and reference images. */
async function preparePage(bookId: string, pageId: string, note: string): Promise<PageWork> {
  const book = await updateBook(bookId, (b) => {
    const p = allPages(b).find((x) => x.id === pageId)!
    p.illustration.status = 'generating'
    p.illustration.error = null
  })
  const page = allPages(book).find((x) => x.id === pageId)!
  const cast = book.characters.filter((c) => page.cast.includes(c.id))

  // Reference images: every approved portrait first, then real photos while there is room (model handles ~5 well).
  const refs: Img[] = []
  const legendParts: string[] = []
  const portraits = await Promise.all(cast.map((c) => loadImg(bookId, c.approvedImageId!)))
  const photoBudget = Math.max(0, 5 - cast.length)
  let n = 1
  for (const [i, c] of cast.entries()) {
    const imgs = [portraits[i]]
    // A toy's photo is a frozen pose; giving it to the illustrator makes it paste that pose on every page.
    if (i < photoBudget && c.photoIds[0] && c.kind !== 'fictional') imgs.push(await loadImg(bookId, c.photoIds[0]))
    refs.push(...imgs)
    legendParts.push(
      imgs.length === 2
        ? `Images ${n}-${n + 1}: ${c.name}'s approved illustrated portrait (match this face and drawing style) and a real photo of ${c.name}.`
        : `Image ${n}: ${c.name}'s approved illustrated portrait (match this face and drawing style).`,
    )
    n += imgs.length
  }
  const scene = note ? `${page.scene} Parent's request for this picture (may be Hebrew): ${note}` : page.scene
  const prompt = P.pagePrompt(book, { number: page.number, scene, cast: page.cast }, legendParts.join(' '), page.extras, book.outfits)
  const judgeRefs = cast.map((c, i) => ({
    key: `C${i + 1}`,
    description: `${c.name}, ${c.description}`,
    images: [portraits[i]],
  }))
  // Landscape book: cover and pages share one size.
  return { pageId, prompt, refs, judgeRefs, castNames: cast.map((c) => c.name), extras: page.extras, aspect: '4:3' }
}

/** Save one drawn try, let the judge score it, and keep it among the page's tries. */
async function judgeAndKeep(bookId: string, w: PageWork, image: Buffer, meter: CostLog): Promise<{ imageId: string; score: number; judge: JudgeResult }> {
  const imageId = await saveImage(bookId, image)
  let judge = await judgePage({ mime: 'image/jpeg', data: image }, w.judgeRefs, meter)
  // Extras the story asked for are allowed; the judge cannot know which those are by itself.
  if (w.extras && judge.extra.length && !judge.error) {
    judge = { ...judge, pass: Object.values(judge.scores).every((s) => s >= config.judgeThreshold) && !judge.missing.length }
  }
  // Show names instead of C1/C2 to people reading the review screen.
  judge.scores = Object.fromEntries(Object.entries(judge.scores).map(([k, v]) => [w.castNames[Number(k.slice(1)) - 1] ?? k, v]))
  const score = Math.min(...w.castNames.map((name) => judge.scores[name] ?? 0)) - (judge.extra.length && !w.extras ? 5 : 0)
  await updateBook(bookId, (b) => {
    const p = allPages(b).find((x) => x.id === w.pageId)!
    p.illustration.attempts.push({ imageId, at: new Date().toISOString(), judge })
    addCosts(b, meter)
  })
  Object.assign(meter, emptyMeter())
  return { imageId, score, judge }
}

/** Show the chosen try as the page's picture. */
async function finishPage(bookId: string, pageId: string, imageId: string) {
  await updateBook(bookId, (b) => {
    const p = allPages(b).find((x) => x.id === pageId)!
    p.illustration.imageId = imageId
    p.illustration.status = 'ready'
    p.illustration.outdated = false
    p.illustration.review = null
  })
}

async function failPage(bookId: string, pageId: string) {
  await updateBook(bookId, (b) => {
    const p = allPages(b).find((x) => x.id === pageId)
    if (p) {
      p.illustration.status = 'failed'
      p.illustration.error = 'הציור נכשל. אפשר לנסות שוב.'
    }
  })
}

async function illustrateOne(bookId: string, pageId: string, note: string) {
  const w = await preparePage(bookId, pageId, note)
  const meter = emptyMeter()
  let best: { imageId: string; score: number } | null = null
  for (let t = 1; t <= config.maxTries; t++) {
    const image = await generateImage(w.prompt, w.refs, w.aspect, meter)
    const tried = await judgeAndKeep(bookId, w, image, meter)
    if (!best || tried.score > best.score) best = tried
    if (tried.judge.pass) break
  }
  await finishPage(bookId, pageId, best!.imageId)
}

// ---------------- after payment: the rest of the book at half price ----------------

/**
 * Draw the pages that waited for the order. With batching on, they go to Google's Batch API: the same model,
 * prompt and reference images at half the price, ready within 24 hours (usually much sooner). Tal checks every
 * book before print anyway, so nobody is waiting on these minutes.
 */
export function startPaidPages(bookId: string, pageIds: string[]): Promise<ServerBook> {
  if (!config.batchImages) return startIllustrate(bookId, pageIds, '')
  return startJob(
    bookId,
    'illustrate',
    BATCH_MESSAGE,
    pageIds.length,
    async (progress) => {
      await illustrateBatch(bookId, { round: 0, pending: [...pageIds], batches: [], best: {} }, pageIds.length, progress)
    },
    (b) => {
      for (const p of allPages(b)) if (pageIds.includes(p.id)) p.illustration.status = 'pending'
    },
  )
}

const BATCH_MESSAGE = 'מציירים את שאר הספר. בדרך כלל זה לוקח פחות משעה, ולפעמים עד יום. אפשר לסגור את הדף ולחזור אחר כך.'

/** After a restart: keep waiting for batches that were already sent (they are paid for). */
function resumePaidPages(book: ServerBook): Promise<ServerBook> {
  const state = book.imageBatch!
  const total = allPages(book).filter((p) => state.pending.includes(p.id) || p.illustration.status === 'ready').length
  return startJob(book.id, 'illustrate', BATCH_MESSAGE, total, async (progress) => {
    await illustrateBatch(book.id, state, total, progress)
  })
}

async function illustrateBatch(bookId: string, state: ImageBatchState, total: number, progress: (done: number) => Promise<void>) {
  const save = () =>
    updateBook(bookId, (b) => {
      b.imageBatch = state.pending.length || state.batches.length ? structuredClone(state) : null
    })
  const works = new Map<string, PageWork>()
  for (const id of state.pending) works.set(id, await preparePage(bookId, id, ''))
  const meter = emptyMeter()
  const fallback: string[] = []
  let done = total - state.pending.length
  await progress(done)

  while (state.pending.length) {
    if (!state.batches.length) {
      if (state.round >= config.maxTries) break
      state.round++
      const jobs = state.pending.map((id) => {
        const w = works.get(id)!
        return { key: id, prompt: w.prompt, refs: w.refs, aspect: w.aspect }
      })
      const { submitted, failedKeys } = await submitImageBatch(jobs, `bookmoi ${bookId} round ${state.round}`)
      state.batches = submitted
      // Pages Google would not take in a batch are drawn the normal way at the end, so the book is never stuck.
      if (failedKeys.length) {
        fallback.push(...failedKeys)
        state.pending = state.pending.filter((id) => !failedKeys.includes(id))
      }
      await save()
      continue
    }
    for (const batch of [...state.batches]) {
      const timedOut = Date.now() - Date.parse(batch.submittedAt) > config.batchTimeoutMs
      const check = await checkImageBatch(batch, meter)
      if (!check.done && !timedOut) continue
      const images = check.done ? check.images : new Map<string, Buffer | null>()
      if (!check.done || check.state !== 'BATCH_STATE_SUCCEEDED') console.warn(`image batch ${batch.name} ended: ${check.done ? check.state : 'timed out'}`)
      for (const id of batch.keys) {
        const image = images.get(id)
        if (!image) continue
        const tried = await judgeAndKeep(bookId, works.get(id)!, image, meter)
        if (!state.best[id] || tried.score > state.best[id].score) state.best[id] = { imageId: tried.imageId, score: tried.score }
        if (tried.judge.pass) {
          await finishPage(bookId, id, tried.imageId)
          state.pending = state.pending.filter((x) => x !== id)
          await progress(++done)
        }
      }
      // Pages still pending (rejected by the judge, or no picture came back) go into the next round.
      state.batches = state.batches.filter((x) => x.name !== batch.name)
      await save()
    }
    if (state.batches.length) await sleep(config.batchPollMs)
  }

  // Out of rounds: keep each page's best try; a page that never got a picture is drawn the normal way.
  for (const id of state.pending) {
    if (state.best[id]) {
      await finishPage(bookId, id, state.best[id].imageId)
      await progress(++done)
    } else fallback.push(id)
  }
  state.pending = []
  state.batches = []
  await save()
  await charge(bookId, meter)
  for (const id of fallback) {
    await illustrateOne(bookId, id, '').catch(async (e) => {
      console.error('page failed', e)
      await failPage(bookId, id)
    })
    await progress(++done)
  }
}

/** The parent picks a different try of the same page (all tries are kept). */
export function chooseAttempt(bookId: string, pageId: string, imageId: string): Promise<ServerBook> {
  return updateBook(bookId, (b) => {
    const p = allPages(b).find((x) => x.id === pageId)
    if (!p || !p.illustration.attempts.some((a) => a.imageId === imageId)) throw new Error('bad attempt')
    p.illustration.imageId = imageId
  })
}

// ---------------- 6. text edits ----------------

export function startEdit(bookId: string, pageId: string, newText: string, mode: 'preserve-rest' | 'revise-rest'): Promise<ServerBook> {
  return startJob(bookId, 'rewrite', mode === 'revise-rest' ? 'מעדכנים את המשך הסיפור' : 'שומרים ומנקדים', 1, async (progress) => {
    const book = await getBook(bookId)
    const index = book.pages.findIndex((p) => p.id === pageId)
    if (index < 0) throw new Error('no page')
    const meter = emptyMeter()
    if (mode === 'preserve-rest') {
      const out = await textJson<P.EditOut>(P.storySystem(book), P.editPagePrompt(book, index, newText), P.editSchema, meter, () => ({
        text: newText,
        text_niqqud: newText,
        scene_en: book.pages[index].scene,
        scene_changed: false,
      }))
      await updateBook(bookId, (b) => {
        const p = b.pages[index]
        p.plainText = out.text
        p.text = b.vocalized ? out.text_niqqud : out.text
        if (out.scene_changed) {
          p.scene = out.scene_en
          p.illustration.outdated = true
        }
        addCosts(b, meter)
      })
    } else {
      const out = await textJson<P.ReviseOut>(P.storySystem(book), P.revisePrompt(book, index, newText), P.reviseSchema, meter, () => ({
        pages: book.pages.slice(index).map((p, i) => ({
          text: i === 0 ? newText : `${p.plainText} (עודכן)`,
          text_niqqud: i === 0 ? newText : `${p.plainText} (עודכן)`,
          scene_en: p.scene,
          characters: book.characters.filter((c) => p.cast.includes(c.id)).map((c) => c.name),
          extras: p.extras,
          scene_changed: i > 0,
        })),
      }))
      await updateBook(bookId, (b) => {
        out.pages.forEach((o, i) => {
          const p = b.pages[index + i]
          if (!p) return
          p.plainText = o.text
          p.text = b.vocalized ? o.text_niqqud : o.text
          if (o.scene_changed) {
            p.scene = o.scene_en
            p.cast = castIds(b, o.characters)
            p.extras = o.extras ?? ''
            p.illustration.outdated = true
          }
        })
        addCosts(b, meter)
      })
    }
    await progress(1)
  })
}

// ---------------- mock story ----------------

function mockStory(book: ServerBook): P.StoryOut {
  const [hero, ...others] = book.characters
  const friend = others[0]?.name ?? 'הירח'
  const lines = [
    `בוקר אחד ${hero.name} התעורר וגילה שמשהו חסר.`,
    `${hero.name} חיפש מתחת למיטה, ומצא רק גרב אחת.`,
    `"אולי זה בגינה?" אמר ${hero.name} ל${friend}.`,
    `בגינה היו פרחים, פרפר צהוב ושלולית גדולה.`,
    `קפצו בשלולית, שפריץ! כולם צחקו.`,
    `ואז, מאחורי העץ, ${hero.name} ראה משהו נוצץ.`,
    `זה היה בדיוק מה שחיפשו כל היום.`,
    `בלילה ${hero.name} נרדם מחייך. איזה יום!`,
  ]
  return {
    title: `הַיּוֹם הַגָּדוֹל שֶׁל ${hero.name}`.replace(/[֑-ׇ]/g, ''),
    title_niqqud: `הַיּוֹם הַגָּדוֹל שֶׁל ${hero.name}`,
    outfits: book.characters.map((c) => ({ character: c.name, outfit_en: 'a striped t-shirt and red shorts' })),
    cover_scene_en: 'All characters smile together in a sunny garden.',
    pages: Array.from({ length: config.bookPages }, (_, i) => ({
      text: lines[i % lines.length],
      text_niqqud: lines[i % lines.length],
      scene_en: `Scene ${i + 1} of the mock story.`,
      characters: book.characters.map((c) => c.name),
      extras: '',
    })),
  }
}

export function isRunning(bookId: string) {
  return running.has(bookId)
}

export type { ServerCharacter }
