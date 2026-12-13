/**
 * Everything we say to the models, in one file, so wording can be tuned
 * without touching the pipeline. Story prompts are in English with Hebrew output.
 */
import type { ServerBook, ServerCharacter } from '../src/shared/api.ts'

export const STYLE =
  "Classic children's picture-book illustration: soft watercolor and gouache, gentle pencil linework, warm natural palette, " +
  'cozy and friendly, suitable for ages 2-6. No text, letters or numbers anywhere in the image.'

const KIND_EN: Record<string, string> = { child: 'child', adult: 'adult', pet: 'pet', fictional: 'toy or imaginary character' }
export const kindEn = (c: ServerCharacter) => KIND_EN[c.kind ?? 'child'] ?? 'character'

export function portraitGridPrompt(c: ServerCharacter, photoCount: number): string {
  const who = kindEn(c)
  const framing = c.kind === 'pet' ? 'head and upper body' : 'head and shoulders'
  return (
    `MOCKLABEL[${c.name}] Character design for a personalized children's picture book. ` +
    `Make a 2x2 grid of FOUR separate portraits of THIS EXACT ${who} from the ${photoCount > 1 ? 'reference photos' : 'reference photo'}` +
    `${photoCount > 1 ? ' (the first photo shows the face best)' : ''}. ` +
    `Each portrait sits in its own panel, separated by wide plain cream gutters. Each panel: ${framing}, ` +
    `top-left and top-right facing the viewer, bottom-left and bottom-right in three-quarter view, a gentle happy expression, plain warm paper background. ` +
    `The four panels are four slightly different artistic interpretations (vary line weight and how stylized the features are) ` +
    `but every panel must be unmistakably the same individual: a parent must instantly recognize their own ${who}. ` +
    `Identity: ${c.description} ` +
    (c.identifyingFeatures.length ? `Must keep: ${c.identifyingFeatures.join('; ')}. ` : '') +
    (c.appearanceNotes ? `Parent's notes (may be Hebrew): ${c.appearanceNotes}. ` : '') +
    (c.feedback ? `The parent rejected the previous options and asks (may be Hebrew): ${c.feedback}. ` : '') +
    `Do not prettify or make generic. ${STYLE}`
  )
}

// Words per page (Tal, 13.12.2026): less than the first research-based version, which read heavy,
// but more than the very first demo's line and a half. A hard cap, because models tend to write up to the limit.
const AGE_GUIDE: Record<number, string> = {
  2: 'about 6 words per page and NEVER more than 8 (two very short rhyming lines), lots of repetition, sounds and simple everyday words',
  3: 'about 10 words per page and NEVER more than 12 (two short rhyming lines), repetition and a gentle rhythm',
  4: 'about 13 words per page and NEVER more than 16 (two rhyming lines, sometimes four very short ones), a simple clear plot with one small problem that gets solved',
  5: 'about 18 words per page and NEVER more than 22 (two to four rhyming lines), a clear plot, a bit of dialogue, a little humor',
  6: 'about 24 words per page and NEVER more than 30 (four rhyming lines), richer vocabulary, dialogue and a satisfying twist',
}

export function castForStory(book: ServerBook): string {
  return book.characters
    .map((c) => {
      const pron = c.pronouns === 'she' ? 'feminine (היא)' : c.pronouns === 'he' ? 'masculine (הוא)' : 'choose by name'
      return `- "${c.name}": ${c.role === 'protagonist' ? 'MAIN character' : 'supporting character'}, a ${kindEn(c)}; Hebrew grammatical gender ${pron}. Looks: ${c.description}`
    })
    .join('\n')
}

/**
 * What makes a picture book work when read aloud (craft notes distilled from
 * picture-book writing guides and well-loved Hebrew books for ages 2-6).
 */
const CRAFT =
  `CRAFT RULES (a real bookshop-quality picture book, not a list of events):\n` +
  `- Structure across the spreads: open with the hero in their world and a clear wish or problem in the first 1-2 spreads; ` +
  `then THREE attempts or episodes that build (rule of three), each funnier, bigger or more surprising than the last; ` +
  `a peak moment where it looks like it won't work; the hero solves it by their OWN idea or kindness (never an adult who fixes it); ` +
  `a warm ending that calls back to the opening with a small twist or joke.\n` +
  `- A short refrain (2-5 words) that returns 3-4 times and that a child can shout along. Sounds and onomatopoeia (בּוּם! שְׁפְּלָאשׁ!) where they fit.\n` +
  `- Page turns: end most spreads with a small hook (a question, "ואז...", a surprise waiting) so the child wants to turn the page.\n` +
  `- Show, don't preach: the theme is felt through what happens, never stated as a moral.\n` +
  `- Concrete, sensory, specific details from the parent's idea and the characters' real quirks (a pet's habit, a toy's look). ` +
  `Supporting characters have personality and do things, not just tag along.\n` +
  `- Humor kids get: silly surprises, a character misunderstanding something, an animal doing a human thing.\n` +
  `- RHYMING VERSE (Tal, 13.12.2026), like the classic Hebrew picture books (מעשה בחמישה בלונים, אליעזר והגזר, ספרי לאה גולדברג ומרים ילן-שטקליס): ` +
  `each page is short lines that rhyme in pairs (AABB), one line per row (separate lines with \\n), with a steady beat that is fun to read aloud. ` +
  `Rhyme on the last stressed syllable the way Israelis hear it (גזר / חזר, בית / זית, כדור / סגור), not just the same last letter. ` +
  `The rhyme serves the story: correct, natural Hebrew grammar and the right word always come first, never a made-up or archaic word for the sake of a rhyme. ` +
  `The refrain rhymes too.\n` +
  `- Every spread is a different visual moment (new place, action or emotion) so the illustrations never repeat.\n`

const AMOUNT_GUIDE: Record<string, string> = {
  less: ' The parent asked for LESS text: about half of that per page (one short rhyming couplet or a single line is fine), let the pictures carry the story.',
  normal: '',
  more: ' The parent asked for MORE text: about one and a half times that per page (more rhyming lines), with more dialogue and description, still read-aloud friendly.',
}

export function storySystem(book: ServerBook): string {
  return (
    `You are an award-winning Israeli children's author writing an original personalized picture book in Hebrew for a ${book.readerAge}-year-old. ` +
    `Write natural, warm, modern Israeli Hebrew (not translated-sounding), age-appropriate, kind, never scary beyond a gentle moment of tension, ` +
    `with a comforting ending. ${AGE_GUIDE[book.readerAge] ?? AGE_GUIDE[4]}.${AMOUNT_GUIDE[book.textAmount ?? 'normal'] ?? ''}\n${CRAFT}` +
    `Use each character's correct grammatical gender everywhere. ` +
    (book.vocalized
      ? `For every Hebrew text also give a fully vocalized version (ניקוד מלא, as printed in Israeli picture books): every letter that takes a vowel gets its niqqud, ` +
        `including dagesh and shin/sin dots; double-check each word, and the vocalized text must be letter-for-letter the same words as the plain text. `
      : `The book is printed without niqqud: the *_niqqud fields must be identical to the plain text. `) +
    `Illustrations: each page also gets an English scene description for the illustrator. Only the listed characters are drawn as figures; ` +
    `avoid extra people (no friends, parents, crowds) unless the story truly needs them, and list any extra figure that must be visible in "extras". ` +
    `Refer to characters in English scene text by their exact Hebrew names as given. Describe the setting, action, pose and expression; vary the composition between pages ` +
    `(close-ups, wide shots, different angles). Keep each character's outfit consistent unless the scene changes it (pajamas at night, coat in rain) and say what they wear.`
  )
}

// ---------------- variety ----------------

const PLACES = [
  'a seaside town with a lighthouse and tide pools', 'a busy outdoor market', 'a snowy mountain cabin', 'a desert with dunes and a camel caravan',
  'a botanical garden with giant leaves', 'a train journey through hills and tunnels', 'a fruit orchard during harvest', 'a city rooftop garden',
  'a forest with a stream and stepping stones', 'a children\'s museum with dinosaur skeletons', 'a farm with a red barn', 'a sailboat on a calm lake',
  'a library with secret reading nooks', 'a hot-air balloon festival', 'a neighborhood bakery before dawn', 'a starry campsite',
  'an old port with fishing boats', 'a sunflower field', 'a carnival with a carousel', 'a cave with glowing crystals',
  'grandma\'s kitchen and backyard', 'an Israeli kibbutz with a pecan grove', 'Jerusalem stone alleys', 'a Tel Aviv beach promenade',
]
const SEASONS = ['spring blossoms', 'a hot summer day', 'golden autumn leaves', 'a rainy winter day', 'the first warm day after winter']
const TIMES = ['early morning light', 'a bright midday', 'late afternoon golden light', 'sunset', 'a cozy evening with lamps']

/** A fresh setting for each book, avoiding ones already used for the same heroes. */
export function pickWorld(avoid: string[]): string {
  const free = PLACES.filter((p) => !avoid.some((a) => a.includes(p)))
  const pool = free.length ? free : PLACES
  const r = (a: string[]) => a[Math.floor(Math.random() * a.length)]
  return `${r(pool)}, ${r(SEASONS)}, ${r(TIMES)}`
}

function worldLine(book: ServerBook, earlier: string[]): string {
  return (
    `Setting suggestion for this book (use it unless the parent's idea clearly sets another place): ${book.world}. ` +
    `Travel through at least 3 clearly different spots within or around it. ` +
    (earlier.length ? `Earlier books about these same characters were: ${earlier.join(' | ')}. Do not repeat their settings, situations or jokes. ` : '')
  )
}

export function ideasPrompt(book: ServerBook, earlier: string[] = []): string {
  return (
    `Characters:\n${castForStory(book)}\n\nThe parent's idea (Hebrew, may be one sentence or a detailed outline):\n"""${book.idea}"""\n` +
    (book.theme ? `Theme or message: ${book.theme}\n` : '') +
    worldLine(book, earlier) +
    `\nPropose 3 clearly different story directions that all respect the parent's idea: e.g. one funny, one adventurous, one cozy. ` +
    `Each needs a clear wish or problem and a satisfying twist. For each: a catchy Hebrew title and a 2-3 sentence Hebrew summary ` +
    `(plain text, no niqqud) a parent can read in seconds.`
  )
}

export function storyPrompt(book: ServerBook, pages: number, direction: string, notes: string, earlier: string[] = []): string {
  return (
    `Characters:\n${castForStory(book)}\n\nThe parent's idea:\n"""${book.idea}"""\n` +
    (book.theme ? `Theme or message: ${book.theme}\n` : '') +
    (direction ? `Chosen story direction: ${direction}\n` : '') +
    (notes ? `Extra wishes from the parent: ${notes}\n` : '') +
    worldLine(book, earlier) +
    `\nEvery page must happen in a different location or a clearly different part of the setting, with a different action and camera angle ` +
    `(close-up, wide view, from above, from behind); never two pages that look alike. ` +
    `\nFirst write a short private plan in "outline" (English: the wish, the three attempts, the peak, the hero's own solution, the callback ending, the refrain). ` +
    `Then write the complete book following it: a catchy title and exactly ${pages} spreads ("pages") of story text. Also describe the front cover scene ` +
    `(all main characters together, the upper third calm and simple because the title is printed there), and each character's default outfit in English.`
  )
}

export function editPagePrompt(book: ServerBook, pageIndex: number, newText: string): string {
  return (
    `Characters:\n${castForStory(book)}\n\nThe book so far:\n${storyDump(book)}\n\n` +
    `The parent rewrote page ${pageIndex + 1} to this text (plain Hebrew):\n"""${newText}"""\n` +
    `Keep the parent's words exactly (fix only obvious typos). Give the vocalized version, and an updated English scene description for this page. ` +
    `Set scene_changed to true only if the picture must change to match the new text.`
  )
}

export function revisePrompt(book: ServerBook, pageIndex: number, newText: string): string {
  const after = book.pages.length - pageIndex - 1
  return (
    `Characters:\n${castForStory(book)}\n\nThe book so far:\n${storyDump(book)}\n\n` +
    `The parent rewrote page ${pageIndex + 1} to this text (plain Hebrew):\n"""${newText}"""\n` +
    `Keep the parent's words exactly (fix only obvious typos). Then rewrite the following ${after} pages so the plot continues naturally from the change ` +
    `(same number of pages, same style and length per page, in the same rhyming verse; keep pages that still fit as they are). ` +
    `Return the edited page first and then the ${after} following pages: ${after + 1} pages in total. ` +
    `For each returned page set scene_changed to true if its picture must change.`
  )
}

function storyDump(book: ServerBook): string {
  return book.pages.map((p, i) => `Page ${i + 1}: ${p.plainText}\n  [scene: ${p.scene}]`).join('\n')
}

export function pagePrompt(
  book: ServerBook,
  page: { number: number; scene: string; cast: string[] },
  legend: string,
  extras: string,
  outfits: Record<string, string>,
): string {
  const cast = book.characters.filter((c) => page.cast.includes(c.id))
  const who = cast
    .map((c) => `${c.name} (a ${kindEn(c)}: ${c.description}${outfits[c.id] ? `; default outfit: ${outfits[c.id]}` : ''})`)
    .join('; ')
  const isCover = page.number === 0
  return (
    `MOCKLABEL[${isCover ? 'כריכה' : `עמוד ${page.number}`}] ` +
    (isCover ? 'Front cover illustration of a picture book. ' : `Illustrate page ${page.number} of a picture book. `) +
    `CAST: exactly ${cast.length === 1 ? 'one main character' : `${cast.length} main characters`}: ${who}. ` +
    (extras ? `Also visible: ${extras}. No other people or animals.` : 'NO other people or animals anywhere (no extra pets, no background people).') +
    ` ${legend} Scene: ${page.scene} ` +
    `Draw every character in a pose, angle and action that fits THIS scene (turned, moving, from the side or back when natural); ` +
    `never copy the pose or framing of a reference image. ` +
    (cast.some((c) => c.kind === 'fictional')
      ? `Toys and imaginary characters are alive in this story: they move, bend, gesture and show feelings like a character, while keeping their exact colors, shape and markings. `
      : '') +
    (isCover ? 'Keep the upper third of the image calm and simple (sky or plain wall) for the printed title. ' : '') +
    `Identity must match the references exactly regardless of lighting, pose or expression: never change face shape, hair color or length, ` +
    `skin tone, or an animal's coat and nose color. ${STYLE}`
  )
}

// ---------------- JSON schemas for structured output ----------------

const str = { type: 'string' }
const obj = (properties: Record<string, object>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
})

export const ideasSchema = obj({ ideas: { type: 'array', items: obj({ title: str, summary: str }) } })

const pageItem = obj({
  text: str,
  text_niqqud: str,
  scene_en: str,
  characters: { type: 'array', items: str },
  extras: str,
})

export const storySchema = obj({
  outline: str,
  title: str,
  title_niqqud: str,
  outfits: { type: 'array', items: obj({ character: str, outfit_en: str }) },
  cover_scene_en: str,
  pages: { type: 'array', items: pageItem },
})

export const editSchema = obj({ text: str, text_niqqud: str, scene_en: str, scene_changed: { type: 'boolean' } })

export const reviseSchema = obj({
  pages: {
    type: 'array',
    items: obj({ text: str, text_niqqud: str, scene_en: str, characters: { type: 'array', items: str }, extras: str, scene_changed: { type: 'boolean' } }),
  },
})

export interface StoryOut {
  outline?: string
  title: string
  title_niqqud: string
  outfits: { character: string; outfit_en: string }[]
  cover_scene_en: string
  pages: { text: string; text_niqqud: string; scene_en: string; characters: string[]; extras: string }[]
}
export interface EditOut {
  text: string
  text_niqqud: string
  scene_en: string
  scene_changed: boolean
}
export interface ReviseOut {
  pages: (StoryOut['pages'][number] & { scene_changed: boolean })[]
}
