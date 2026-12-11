// End-to-end check of the whole ordering flow in a real Chrome, against the server in mock mode
// (placeholder pictures and story, no AI, no cost).
// Usage: npm run build && GEN_MODE=mock MOCK_DELAY_MS=150 DATA_DIR=/tmp/bm-order PORT=4174 node server/index.ts &
//        BASE_URL=http://localhost:4174/ npm run verify:order
// Set DEMO_PASSWORD=... on the server and LOGIN=... here to also test the login screen.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4174/'
const SHOTS = 'verification/screenshots'
mkdirSync(SHOTS, { recursive: true })
const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const maker = await browser.newPage()
async function makeImage(w, h, color, label) {
  const b64 = await maker.evaluate(
    async ({ w, h, color, label }) => {
      const c = new OffscreenCanvas(w, h)
      const g = c.getContext('2d')
      g.fillStyle = color
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#fff'
      g.font = `${Math.round(w / 8)}px sans-serif`
      g.fillText(label, w / 10, h / 2)
      const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
      const buf = new Uint8Array(await blob.arrayBuffer())
      let s = ''
      buf.forEach((b) => (s += String.fromCharCode(b)))
      return btoa(s)
    },
    { w, h, color, label },
  )
  return Buffer.from(b64, 'base64')
}
const kid = { name: 'gal.jpg', mimeType: 'image/jpeg', buffer: await makeImage(1000, 1200, '#c0763a', 'GAL') }
const kidBody = { name: 'gal-body.jpg', mimeType: 'image/jpeg', buffer: await makeImage(800, 1200, '#a0663a', 'BODY') }
const dog = { name: 'apchi.jpg', mimeType: 'image/jpeg', buffer: await makeImage(900, 900, '#6b8e23', 'DOG') }
await maker.close()

const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'he-IL' })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })

// 0. Login (only when the server has a password)
await page.goto(BASE + '#/books')
if (process.env.LOGIN) {
  await page.getByLabel('סיסמה').fill('wrong')
  await page.getByRole('button', { name: 'כניסה' }).click()
  await page.getByText('הסיסמה לא נכונה').waitFor()
  check('login: wrong password refused in Hebrew', true)
  await shot('o0-login')
  await page.getByLabel('סיסמה').fill(process.env.LOGIN)
  await page.getByRole('button', { name: 'כניסה' }).click()
}
await page.getByRole('heading', { name: 'הספרים שלי', level: 1 }).waitFor()
errors.length = 0 // the wrong-password 401 above is expected

// 1. Draft: story + 2 characters (child with 2 photos, dog with 1)
await page.getByRole('button', { name: 'ספר חדש' }).click()
const panel = page.locator('.char-panel')
await panel.getByLabel('השם בספר').fill('גל')
await panel.getByRole('radio', { name: 'ילד או ילדה' }).check()
await panel.getByRole('radio', { name: 'הוא' }).check()
await panel.locator('input[type=file][multiple]').setInputFiles([kid, kidBody])
await page.waitForFunction(() => [...document.querySelectorAll('.char-panel img.photo')].filter((i) => i.naturalWidth > 0).length === 2)
await page.getByRole('button', { name: /עוד דמות/ }).click()
await page.getByRole('heading', { name: 'התמונות של דמות משנה 1' }).waitFor()
await panel.getByLabel('השם בספר').fill('אפצ׳י')
await panel.getByRole('radio', { name: 'חיית מחמד' }).check()
await panel.getByRole('radio', { name: 'היא' }).check()
await panel.locator('input[type=file][multiple]').setInputFiles([dog])
await page.waitForFunction(() => [...document.querySelectorAll('.char-panel img.photo')].filter((i) => i.naturalWidth > 0).length === 1)
await page.getByRole('link', { name: 'המשך לסיפור' }).click()
await page.getByLabel('רעיון לסיפור').fill('גל והכלבה אפצ׳י יוצאים לחפש את הקשת אחרי הגשם.')
await page.getByRole('radio', { name: 'גיל 4' }).check()
await page.getByRole('radio', { name: /כמה כיווני סיפור/ }).check()
await page.getByRole('link', { name: 'המשך לסקירה' }).click()
await page.getByRole('heading', { name: 'סקירת הספר' }).waitFor()
await shot('o1-overview-ready')

// 2. Create: uploads and starts drawing characters
await page.getByRole('button', { name: 'יצירת הספר' }).click()
await page.getByRole('heading', { name: /באמת שלכם/ }).waitFor()
check('create: moved to character approval', page.url().includes('/characters'))
await page.locator('.approve-card').first().locator('.candidate input').first().waitFor({ state: 'attached', timeout: 20000 })
await page.waitForFunction(() => document.querySelectorAll('.candidate img').length === 8, null, { timeout: 20000 })
check('4 portrait options per character (8 shown)', true)
await shot('o2-characters')

// redo one character with feedback
await page.locator('.approve-card').nth(1).getByRole('button', { name: /ציירו לי 4 חדשות/ }).click()
await page.locator('.approve-card').nth(1).getByLabel(/מה לא מדויק/).fill('האף חום, לא ורוד')
await page.locator('.approve-card').nth(1).getByRole('button', { name: 'ציירו 4 חדשות' }).click()
await page.getByText('סבב 2').waitFor({ timeout: 20000 })
check('redo: new round of 4 for the dog', true)

await page.locator('.approve-card').nth(0).locator('.candidate').nth(2).click()
await page.locator('.approve-card').nth(0).getByText('אושר ✓').waitFor()
await page.waitForFunction(() => document.querySelectorAll('.approve-card')[1].querySelectorAll('.candidate img').length === 4)
await page.locator('.approve-card').nth(1).locator('.candidate').nth(0).click()
await page.getByRole('link', { name: /ממשיכים לסיפור/ }).click()

// 3. Story: 3 directions, pick one, write
await page.getByRole('heading', { name: 'לאן הסיפור הולך?' }).waitFor()
await page.locator('.idea-choice').nth(2).waitFor({ timeout: 20000 })
check('3 story directions + "my own idea"', (await page.locator('.idea-choice').count()) === 4)
await shot('o3-ideas')
await page.locator('.idea-choice').nth(1).click()
await page.getByLabel(/משפט שחייב להופיע/).fill('שאפצ׳י תנבח "הב הב" בסוף')
await page.getByRole('radio', { name: /יותר מלל/ }).check()
check('text amount: more / normal / less offered', (await page.getByRole('radio', { name: /פחות מלל|רגיל|יותר מלל/ }).count()) === 3)
await shot('o3b-story-options')
await page.getByRole('button', { name: 'כתבו ואיירו את הספר' }).click()
await page.getByRole('heading', { name: /כותבים את הסיפור|מאיירים את/ }).waitFor()
await shot('o4-making')
await page.waitForURL(/\/book$/, { timeout: 60000 })
await page.getByRole('heading', { level: 1 }).waitFor()
await page.locator('.bv-book .bv-cover img').waitFor({ timeout: 20000 })
check('book viewer: closed cover first, 8 pages + cover in the page strip', (await page.locator('.bv-thumb').count()) === 9)
check('free taste: only cover + 2 pages drawn before payment, 6 locked', (await page.locator('.bv-thumb.is-locked').count()) === 6)
await shot('o5-book-cover')
await page.getByRole('button', { name: /פתיחת הספר/ }).click()
await page.locator('.bv-leaf').waitFor({ state: 'attached' })
check('page turn animation runs', true)
await page.locator('.bv-leaf').waitFor({ state: 'detached' })
await page.getByText('עמוד 1 מתוך 8').waitFor()
check('spread: text on the right, picture on the left', await page.evaluate(() => {
  const t = document.querySelector('.bv-right .bv-text').getBoundingClientRect()
  const i = document.querySelector('.bv-left .bv-art img').getBoundingClientRect()
  return t.left > i.left
}))
await page.keyboard.press('ArrowLeft')
await page.getByText('עמוד 2 מתוך 8').waitFor()
check('arrow key turns to the next page (left = forward)', true)
await shot('o5-book-spread')

// 4. Edit page 1 and rewrite the rest of the plot (allowed before payment: text is cheap)
await page.keyboard.press('ArrowRight')
await page.getByText('עמוד 1 מתוך 8').waitFor()
const tools = page.locator('.page-tools')
await tools.getByRole('button', { name: 'עריכת הטקסט' }).click()
await tools.getByLabel('הטקסט של עמוד 1').fill('גל מצא מטרייה צהובה ענקית.')
await tools.getByRole('radio', { name: /לעדכן גם את המשך העלילה/ }).check()
await shot('o6-edit')
await tools.getByRole('button', { name: 'שמירה' }).click()
await page.locator('.bv-right').getByText('גל מצא מטרייה צהובה ענקית.').waitFor({ timeout: 20000 })
await page.getByText(/מאז שצוירו/).waitFor({ timeout: 20000 })
check('edit: page 2 saved, following pages rewritten and marked', (await page.locator('.bv-thumb.is-outdated').count()) >= 1)

// 5. A locked page cannot be redrawn; redraw page 2 (in the taste) with a note; choose the earlier version back
await page.getByRole('button', { name: /^עמוד 5/ }).click()
await page.getByText('עמוד 5 מתוך 8').waitFor()
check('locked page shows "waits for the order", no redraw', (await page.getByText('הציור הזה מחכה להזמנה').count()) > 0 && (await tools.getByRole('button', { name: /לבקש ציור אחר/ }).count()) === 0)
await page.getByRole('button', { name: /^עמוד 2/ }).click()
await page.getByText('עמוד 2 מתוך 8').waitFor()
await tools.getByRole('button', { name: /לצייר מחדש|לבקש ציור אחר/ }).click()
await tools.getByLabel(/מה לשנות בציור/).fill('שיהיה לילה')
await tools.getByRole('button', { name: 'ציירו מחדש' }).click()
await tools.locator('.attempt').nth(1).waitFor({ timeout: 20000 })
await page.waitForFunction(() => !document.querySelector('.job-bar'), null, { timeout: 20000 })
check('redraw: page 2 has 2 versions', (await tools.locator('.attempt').count()) === 2)
await tools.locator('.attempt').nth(0).click()
await page.waitForFunction(() => document.querySelector('.page-tools .attempt.is-chosen') === document.querySelectorAll('.page-tools .attempt')[0])
check('redraw: choosing the earlier version works', true)

// 6. Checkout (demo, no payment)
await page.getByRole('link', { name: 'אהבתי, להזמנה' }).first().click()
await page.getByRole('heading', { name: 'הזמנה', level: 1 }).waitFor()
check('checkout: submit disabled until required fields', await page.getByRole('button', { name: /תשלום והזמנה/ }).isDisabled())
await page.getByLabel('שם מלא').fill('טל ישראלי')
await page.getByLabel('טלפון').fill('050-1234567')
await page.getByLabel('רחוב ומספר בית').fill('הרצל 1')
await page.getByLabel('עיר').fill('תל אביב')
await page.getByLabel('כמה עותקים?').selectOption('2')
check('checkout: total for 2 copies = 363 ₪', (await page.locator('.price-total dd').innerText()).includes('363'))
await shot('o7-checkout')
await page.getByRole('button', { name: /תשלום והזמנה/ }).click()
await page.waitForURL(/\/book$/)
await page.getByText(/ההזמנה BM-\d+ התקבלה/).waitFor()
check('paid: back in the book, the rest of the pages are being drawn', true)
await page.waitForFunction(() => !document.querySelector('.bv-thumb.is-locked') && !document.querySelector('.job-bar'), null, { timeout: 60000 })
check('paid: all 8 pages drawn', (await page.locator('.bv-thumb.is-locked').count()) === 0)
await page.getByRole('button', { name: 'הכל מושלם, לשלוח להדפסה' }).first().click()
await page.getByRole('heading', { name: /הזמנה BM-\d+/ }).waitFor()
const orderNo = (await page.getByRole('heading', { level: 1 }).innerText()).match(/BM-\d+/)[0]
check('sent to print, order number shown', !!orderNo, orderNo)
await shot('o8-status')

// 7. Book is now read-only for the customer
await page.getByRole('link', { name: 'לצפייה בספר' }).click()
await page.getByText('הספר נשלח להדפסה. כך הוא ייראה.').waitFor()
check('ordered book is read-only', (await page.getByRole('button', { name: 'עריכת הטקסט' }).count()) === 0)

// 8. Admin: review pages, send back, customer sees note, then approve for print
await page.goto(BASE + '#/admin')
await page.getByRole('heading', { name: /ניהול/ }).waitFor()
await page.getByRole('link', { name: /היום הגדול של גל/ }).first().click()
await page.getByRole('heading', { name: new RegExp(`הזמנה ${orderNo}`) }).waitFor()
const firstPage = page.locator('.admin-page').nth(1)
await firstPage.getByLabel('ההערה שלך').fill('הכלב קצת גדול מדי')
await firstPage.getByRole('button', { name: '✗ לא תקין' }).click()
await page.waitForFunction(() => document.querySelectorAll('.admin-page')[1].classList.contains('is-rejected'))
await page.locator('.admin-page').nth(0).getByRole('button', { name: '✓ תקין' }).click()
await page.waitForFunction(() => document.querySelectorAll('.admin-page')[0].classList.contains('is-approved'))
check('admin: page verdicts saved', true)
await shot('o9-admin-book')
await page.getByLabel(/הערה ללקוח/).fill('בעמוד 1 הכלב גדול מדי, אפשר לצייר מחדש?')
await page.getByRole('button', { name: 'החזרה ללקוח לתיקון' }).click()
await page.getByRole('heading', { name: /הוחזר אליכם לתיקון/ }).waitFor()
const csv = await page.evaluate(async () => (await fetch('api/admin/review-log.csv')).text())
check('review log CSV has judge scores and Tal verdicts', csv.includes('rejected') && csv.includes('הכלב קצת גדול מדי') && csv.includes('judge_scores'))

await page.goto(BASE + '#/books')
await page.getByRole('link', { name: /פתיחת היום הגדול של גל/ }).first().click()
await page.getByText('ההזמנה הוחזרה אליכם לתיקון').waitFor()
check('customer sees the returned order with Tal note', await page.getByText('בעמוד 1 הכלב גדול מדי').isVisible())
await page.getByRole('button', { name: 'הכל מושלם, לשלוח להדפסה' }).first().click()
await page.getByRole('heading', { name: new RegExp(`הזמנה ${orderNo}`) }).waitFor()
check('re-send keeps the same order number', true)

await page.goto(BASE + '#/admin')
await page.getByText('מחכות לבדיקה שלך').waitFor()
await shot('o10-admin-list')
await page.getByRole('link', { name: /היום הגדול של גל/ }).first().click()
await page.getByRole('button', { name: 'אישור להדפסה' }).click()
await page.getByRole('heading', { name: /אושר להדפסה/ }).waitFor()
check('admin: approved for print', true)

// 9. Mobile look at the book and checkout
const m = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, locale: 'he-IL' })).newPage()
m.on('pageerror', (e) => errors.push(String(e)))
await m.goto(page.url().replace(/#.*/, '') + '#/books')
if (process.env.LOGIN) {
  await m.getByLabel('סיסמה').fill(process.env.LOGIN)
  await m.getByRole('button', { name: 'כניסה' }).click()
}
await m.getByRole('link', { name: /פתיחת היום הגדול של גל/ }).first().click()
await m.getByRole('heading', { name: /הזמנה BM/ }).waitFor()
await m.getByRole('link', { name: 'לצפייה בספר' }).click()
await m.locator('.bv-mobile img').first().waitFor()
const noOverflow = await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
check('mobile: book has no sideways scroll', noOverflow)
await m.screenshot({ path: `${SHOTS}/om-book.png`, fullPage: true })

check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
