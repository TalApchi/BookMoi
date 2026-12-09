// End-to-end check of the draft wizard in a real Chrome.
// Usage: npm run build && GEN_MODE=mock DATA_DIR=/tmp/bm-test PORT=4173 node server/index.ts & npm run verify
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173/'
const SHOTS = 'verification/screenshots'
mkdirSync(SHOTS, { recursive: true })

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })

// --- make test photos with a canvas ---
const maker = await browser.newPage()
async function makeImage(w, h, color, label, type = 'image/jpeg') {
  const b64 = await maker.evaluate(
    async ({ w, h, color, label, type }) => {
      const c = new OffscreenCanvas(w, h)
      const g = c.getContext('2d')
      g.fillStyle = color
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#fff'
      g.font = `${Math.round(w / 8)}px sans-serif`
      g.fillText(label, w / 10, h / 2)
      const blob = await c.convertToBlob({ type, quality: 0.9 })
      const buf = new Uint8Array(await blob.arrayBuffer())
      let s = ''
      buf.forEach((b) => (s += String.fromCharCode(b)))
      return btoa(s)
    },
    { w, h, color, label, type },
  )
  return Buffer.from(b64, 'base64')
}
const kid1 = { name: 'noa-1.jpg', mimeType: 'image/jpeg', buffer: await makeImage(1200, 1500, '#c0763a', 'NOA 1') }
const kid2 = { name: 'noa-2.jpg', mimeType: 'image/jpeg', buffer: await makeImage(1000, 1000, '#8a5a9e', 'NOA 2') }
const kid2b = { name: 'noa-2-new.png', mimeType: 'image/png', buffer: await makeImage(1100, 1100, '#3a7ec0', 'NEW', 'image/png') }
const dog = { name: 'boten.jpg', mimeType: 'image/jpeg', buffer: await makeImage(900, 900, '#6b8e23', 'DOG') }
const dog2 = { name: 'boten-2.webp', mimeType: 'image/webp', buffer: await makeImage(400, 400, '#2e8b57', 'DOG2', 'image/webp') }
const heic = { name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: Buffer.from('not really heic') }
await maker.close()

const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'he-IL' })
const page = await ctx.newPage()
const consoleErrors = []
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()))
page.on('pageerror', (e) => consoleErrors.push(String(e)))

const idbCount = (store) =>
  page.evaluate(
    (store) =>
      new Promise((res) => {
        const r = indexedDB.open('bookmoi')
        r.onsuccess = () => {
          const q = r.result.transaction(store).objectStore(store).count()
          q.onsuccess = () => {
            res(q.result)
            r.result.close()
          }
        }
      }),
    store,
  )
const waitSaved = () => page.getByRole('status').filter({ hasText: 'נשמר' }).first().waitFor({ timeout: 5000 })
const loadedImgs = (scope = page) =>
  scope.locator('img.photo').evaluateAll((imgs) => imgs.filter((i) => i.complete && i.naturalWidth > 0).length)

// 0. Homepage
await page.goto(BASE)
await page.getByRole('heading', { name: /הילד שלכם/ }).waitFor()
await page.evaluate(() => document.fonts.ready)
check('html lang=he dir=rtl', (await page.evaluate(() => `${document.documentElement.lang}/${document.documentElement.dir}`)) === 'he/rtl')
const fonts = await page.evaluate(() => [
  getComputedStyle(document.querySelector('h1')).fontFamily,
  getComputedStyle(document.querySelector('.home-lede')).fontFamily,
  document.fonts.check('800 40px "Playpen Sans Hebrew"', 'שלום'),
  document.fonts.check('500 20px "Fredoka"', 'שָׁלוֹם'),
])
check('fonts: one handwriting font for the site, Fredoka (book text) loaded', fonts[0].includes('Playpen') && fonts[1].includes('Playpen') && fonts[2] && fonts[3], fonts.join(' | '))
check('home: second heading present', await page.getByRole('heading', { name: /קודם מאשרים את הדמויות/ }).isVisible())
const slider = page.getByRole('slider', { name: 'הזזת קו ההשוואה בין התמונה לאיור' })
await slider.focus()
await page.keyboard.press('ArrowLeft')
await page.keyboard.press('ArrowLeft')
const split = await slider.inputValue()
check('home: compare slider moves with keyboard', split !== '50', `value=${split}`)
check('home: sample art labelled as example', await page.getByText('תמונה ואיור לדוגמה').isVisible())
await page.screenshot({ path: `${SHOTS}/00-home-desktop.png`, fullPage: true })

// 1. Empty state
await page.goto(BASE + '#/books')
await page.getByRole('heading', { name: 'הספרים שלי', level: 1 }).waitFor()
await page.getByText('עוד אין כאן ספרים').waitFor()
check('empty state shown', true)
await page.screenshot({ path: `${SHOTS}/01-empty-desktop.png`, fullPage: true })

// 2. Create draft with story idea (from the homepage button)
await page.goto(BASE)
await page.getByRole('button', { name: 'מתחילים ספר חדש' }).first().click()
await page.getByRole('heading', { name: 'התמונות של הדמות הראשית' }).waitFor()
check('new book starts with the characters', page.url().endsWith('/characters'))
await page.goto(page.url().replace('/characters', '/setup'))
await page.getByRole('heading', { name: 'על מה הספר?' }).waitFor()
check('vocalization on by default', await page.getByRole('switch', { name: 'טקסט מנוקד' }).isChecked())
await page.getByLabel('רעיון לסיפור').fill('נועה והכלב שלה בוטן מחפשים את הירח שנעלם מהחלון.')
await page.getByRole('button', { name: 'מסע לירח בפיג׳מה' }).click()
await page.getByRole('radio', { name: 'גיל 4' }).check()
await page.getByRole('button', { name: 'אומץ' }).click()
await page.getByRole('radio', { name: /ישר לטיוטה מלאה/ }).check()
check('English disabled (coming later)', await page.getByRole('radio', { name: /English/ }).isDisabled())
await waitSaved()
await page.screenshot({ path: `${SHOTS}/02-setup-desktop.png`, fullPage: true })

// 3. Characters: child protagonist
await page.getByRole('link', { name: 'חזרה לדמויות' }).click()
await page.getByRole('heading', { name: 'התמונות של הדמות הראשית' }).waitFor()
const lead = page.locator('.char-panel')
await lead.getByLabel('השם בספר').fill('נועה')
await lead.getByRole('radio', { name: 'ילד או ילדה' }).check()
await lead.getByRole('radio', { name: 'היא' }).check()
await lead.getByLabel('מה חייב להישמר בציור?').fill('משקפיים עגולות, נמש על הלחי השמאלית')
await page.keyboard.press('Enter')
check('features become 2 chips', (await lead.locator('.feature-chip').count()) === 2)
await lead.getByLabel(/הערות על המראה/).fill('שיער מתולתל וקצר יותר מבתמונות')
await lead.getByRole('radio', { name: 'כמו בתמונות' }).check()
await lead.locator('input[type=file][multiple]').setInputFiles([kid1, kid2])
await page.waitForFunction(() => document.querySelectorAll('.char-panel img.photo').length === 2)
await page.waitForFunction(() => [...document.querySelectorAll('.char-panel img.photo')].every((i) => i.naturalWidth > 0))
check('protagonist: 2 photos uploaded', (await loadedImgs(lead)) === 2)

// 4. Dog supporting character
await page.getByRole('button', { name: /עוד דמות/ }).click()
await page.getByRole('heading', { name: 'התמונות של דמות משנה 1' }).waitFor()
const sup = page.locator('.char-panel')
await sup.getByLabel('השם בספר').fill('בוטן')
await sup.getByRole('radio', { name: 'חיית מחמד' }).check()
await sup.getByRole('radio', { name: 'הוא' }).check()
await sup.getByLabel('מה חייב להישמר בציור?').fill('אוזן ימין מקופלת, כתם לבן על החזה')
await sup.getByRole('button', { name: '+ הוספה' }).click()
await sup.locator('input[type=file][multiple]').setInputFiles([dog, dog2])
await page.waitForFunction(() => [...document.querySelectorAll('.char-panel img.photo')].filter((i) => i.naturalWidth > 0).length === 2)
check('dog: 2 photos uploaded', (await loadedImgs(sup)) === 2)
check('avatars row shows both characters', (await page.locator('.avatars img.photo').count()) === 2)
await page.screenshot({ path: `${SHOTS}/03b-characters-dog.png`, fullPage: true })
await page.getByRole('button', { name: /^נועה/ }).click()
await page.getByRole('heading', { name: 'התמונות של נועה' }).waitFor()
await page.getByRole('button', { name: /^בוטן/ }).click()
check('low-resolution warning on 400px photo', await sup.getByText(/חדות נמוכה/).isVisible())
await page.getByRole('button', { name: /^נועה/ }).click()
await page.getByRole('heading', { name: 'התמונות של נועה' }).waitFor()

// 5. Replace a photo
await page.waitForFunction(() => [...document.querySelectorAll('.char-panel img.photo')].filter((i) => i.naturalWidth > 0).length === 2)
const lead2Before = await lead.locator('img.photo').nth(1).getAttribute('src')
await lead.locator('.photo-item').nth(1).locator('input[type=file]').setInputFiles(kid2b)
await page.waitForFunction(
  (before) => {
    const img = document.querySelector('.char-panel').querySelectorAll('img.photo')[1]
    return img && img.getAttribute('src') !== before && img.complete && img.naturalWidth === 1100
  },
  lead2Before,
)
await waitSaved()
check('photo replaced (new 1100px image shown)', true)
await page.waitForTimeout(300)
check('old photo bytes deleted after replace (4 images stored)', (await idbCount('images')) === 4, `count=${await idbCount('images')}`)

// 6. Reject unsupported file with Hebrew message
await lead.locator('input[type=file][multiple]').setInputFiles(heic)
await lead.getByText('חלק מהתמונות לא נוספו').waitFor()
check('HEIC rejected with Hebrew guidance', await lead.getByText(/HEIC/).isVisible())

// remove a dog photo
await page.screenshot({ path: `${SHOTS}/03-characters-desktop.png`, fullPage: true })
await page.getByRole('button', { name: /^בוטן/ }).click()
await sup.getByRole('button', { name: 'הסרה של תמונה 2' }).click()
await waitSaved()
await page.waitForTimeout(300)
check('photo removal deletes bytes (3 images)', (await idbCount('images')) === 3)

// 7. Refresh and reopen
await page.reload()
await page.getByRole('heading', { name: 'התמונות של נועה' }).waitFor()
await page.waitForFunction(() => [...document.querySelectorAll('img.photo')].filter((i) => i.naturalWidth > 0).length === 4) // 2 in panel + 2 avatars
check('after refresh: characters + photos restored', true)
await page.goto(BASE + '#/books')
await page.getByRole('link', { name: 'פתיחת הספר של נועה' }).click()
await page.getByRole('heading', { name: 'סקירת הספר' }).waitFor()
const overview = await page.locator('main').innerText()
for (const text of ['נועה והכלב שלה בוטן', 'מסע לירח בפיג׳מה', 'אומץ', 'גיל 4', 'טקסט מנוקד', 'ישר לטיוטה מלאה', 'בוטן', 'חיית מחמד', 'אוזן ימין מקופלת', 'כתם לבן על החזה', 'נמש על הלחי השמאלית', 'כמו בתמונות']) {
  check(`overview shows "${text}"`, overview.includes(text))
}
await page.waitForFunction(() => [...document.querySelectorAll('img.photo')].filter((i) => i.naturalWidth > 0).length === 3)
check('overview shows all 3 photos', true)
check('create button enabled once the draft is complete', await page.getByRole('button', { name: 'יצירת הספר' }).isEnabled())
await page.screenshot({ path: `${SHOTS}/04-overview-desktop.png`, fullPage: true })

// 8. Edit brief + character from overview
await page.getByRole('link', { name: 'עריכת הסיפור' }).click()
await page.getByLabel('רעיון לסיפור').fill('נועה ובוטן בונים חללית מקרטון.')
await waitSaved()
await page.getByRole('link', { name: /^סקירה/ }).click()
await page.getByRole('link', { name: 'עריכת בוטן' }).click()
await page.waitForFunction(() => document.activeElement?.textContent === 'התמונות של בוטן')
check('character edit link opens and focuses that character', true)
await page.locator('.char-panel').getByLabel('השם בספר').fill('בוטן הגדול')
await waitSaved()
await page.reload()
await page.getByRole('link', { name: /^סקירה/ }).click()
await page.getByRole('heading', { name: 'סקירת הספר' }).waitFor()
const after = await page.locator('main').innerText()
check('edited brief persisted', after.includes('בונים חללית מקרטון'))
check('edited character persisted', after.includes('בוטן הגדול'))

// 9. Storage failure → Hebrew message (simulate quota on photo save)
await page.getByRole('link', { name: /^הדמויות/ }).click()
await page.getByRole('heading', { name: 'התמונות של נועה' }).waitFor()
await page.evaluate(() => {
  const orig = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (value, key) {
    if (this.name === 'images') throw new DOMException('full', 'QuotaExceededError')
    return orig.call(this, value, key)
  }
})
await page.locator('.char-panel input[type=file][multiple]').setInputFiles({ ...dog, name: 'big.jpg' })
await page.getByText(/נגמר המקום לשמירה במכשיר/).waitFor()
check('quota error shown in Hebrew', true)
await page.reload()

// 10. Delete with confirmation (cancel first, then confirm)
await page.goto(BASE + '#/books')
await page.getByRole('button', { name: /מחיקת/ }).click()
await page.getByRole('dialog', { name: 'למחוק את הטיוטה?' }).waitFor()
await page.screenshot({ path: `${SHOTS}/05-delete-dialog.png` })
await page.keyboard.press('Escape')
check('Esc cancels delete', (await page.locator('.book-row').count()) === 1)
await page.getByRole('button', { name: /מחיקת/ }).click()
await page.getByRole('button', { name: 'כן, למחוק לצמיתות' }).click()
await page.getByText('עוד אין כאן ספרים').waitFor()
check('project deleted', true)
check('all photos removed from storage', (await idbCount('images')) === 0 && (await idbCount('projects')) === 0)

// 11. IndexedDB unavailable → Hebrew message
const blocked = await ctx.newPage()
await blocked.addInitScript(() => {
  Object.defineProperty(window, 'indexedDB', { value: { open() { throw new DOMException('no', 'SecurityError') } } })
})
await blocked.goto(BASE + '#/books')
await blocked.getByText('הדפדפן לא מאפשר לשמור טיוטות').waitFor()
check('IndexedDB blocked → Hebrew explanation', true)
await blocked.close()

// 12. Keyboard-only flow
await page.goto(BASE + '#/books')
await page.getByRole('heading', { name: 'הספרים שלי', level: 1 }).waitFor()
await page.waitForTimeout(150)
await page.evaluate(() => document.querySelector('.brand').focus())
await page.keyboard.press('Shift+Tab')
check('skip link is the first stop in tab order', (await page.evaluate(() => document.activeElement?.textContent)) === 'דילוג לתוכן')
await page.keyboard.press('Enter')
check('skip link moves focus to the page heading', (await page.evaluate(() => document.activeElement?.tagName)) === 'H1' && page.url().endsWith('#/books'))
let guard = 0
while ((await page.evaluate(() => document.activeElement?.textContent)) !== 'ספר חדש' && guard++ < 10) await page.keyboard.press('Tab')
await page.keyboard.press('Enter')
await page.getByRole('heading', { name: 'התמונות של הדמות הראשית' }).waitFor()
await page.goto(page.url().replace('/characters', '/setup'))
await page.getByRole('heading', { name: 'על מה הספר?' }).waitFor()
await page.waitForFunction(() => document.activeElement?.tagName === 'H1')
check('focus moves to page heading on navigation', true)
guard = 0
while ((await page.evaluate(() => document.activeElement?.id)) !== 'idea' && guard++ < 20) await page.keyboard.press('Tab')
await page.keyboard.type('סיפור במקלדת בלבד')
guard = 0
while ((await page.evaluate(() => document.activeElement?.getAttribute('name'))) !== 'age' && guard++ < 30) await page.keyboard.press('Tab')
await page.keyboard.press('Space')
await page.keyboard.press('ArrowLeft') // RTL: left = next
const age = await page.evaluate(() => document.querySelector('input[name=age]:checked')?.value)
check('age radios work with arrow keys', age === '3', `age=${age}`)
await page.goto(`${page.url().replace('/setup', '/characters')}`)
await page.getByRole('heading', { name: 'התמונות של הדמות הראשית' }).waitFor()
guard = 0
while ((await page.evaluate(() => document.activeElement?.type)) !== 'file' && guard++ < 40) await page.keyboard.press('Tab')
check('photo upload reachable by keyboard', (await page.evaluate(() => document.activeElement?.type)) === 'file')
const ring = await page.evaluate(() => getComputedStyle(document.activeElement.nextElementSibling).boxShadow)
check('upload button shows visible focus ring', ring !== 'none', ring.slice(0, 40))
await page.goto(BASE + '#/books')
guard = 0
while (!(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')?.startsWith('מחיקת'))) && guard++ < 20)
  await page.keyboard.press('Tab')
await page.keyboard.press('Enter')
await page.waitForFunction(() => document.activeElement?.textContent === 'ביטול')
check('delete dialog opens with focus on safe "cancel"', true)
await page.keyboard.press('Tab')
await page.keyboard.press('Enter')
await page.getByText('עוד אין כאן ספרים').waitFor()
check('keyboard delete confirmed', true)

// 13. Mobile
const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'he-IL',
})
const m = await mobile.newPage()
m.on('pageerror', (e) => consoleErrors.push(String(e)))
const noOverflow = () => m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
await m.goto(BASE)
await m.getByRole('heading', { name: /הילד שלכם/ }).waitFor()
await m.evaluate(() => document.fonts.ready)
check('mobile: no sideways scroll (home)', await noOverflow())
await m.screenshot({ path: `${SHOTS}/m0-home.png`, fullPage: true })
await m.goto(BASE + '#/books')
await m.getByRole('heading', { name: 'הספרים שלי', level: 1 }).waitFor()
check('mobile: no sideways scroll (empty)', await noOverflow())
await m.screenshot({ path: `${SHOTS}/m1-empty.png`, fullPage: true })
await m.getByRole('button', { name: 'ספר חדש' }).tap()
await m.getByLabel('השם בספר').fill('נועה')
await m.locator('input[type=file][multiple]').setInputFiles([kid1, kid2])
await m.waitForFunction(() => [...document.querySelectorAll('.char-panel img.photo')].filter((i) => i.naturalWidth > 0).length === 2)
await m.getByLabel('מה חייב להישמר בציור?').fill('תלתלים חומים, נמשים על האף, רווח בין השיניים')
await m.getByRole('button', { name: '+ הוספה' }).tap()
check('mobile: no sideways scroll (characters)', await noOverflow())
await m.screenshot({ path: `${SHOTS}/m3-characters.png`, fullPage: true })
await m.getByRole('button', { name: /עוד דמות/ }).tap()
await m.locator('.char-panel').getByLabel('השם בספר').fill('בוטן')
await m.locator('.char-panel input[type=file][multiple]').setInputFiles([dog])
await m.waitForFunction(() => [...document.querySelectorAll('.char-panel img.photo')].filter((i) => i.naturalWidth > 0).length === 1)
await m.getByRole('link', { name: 'המשך לסיפור' }).tap()
await m.getByLabel('רעיון לסיפור').fill('נועה ובוטן בגן השעשועים')
await m.getByRole('radio', { name: 'גיל 3' }).check()
check('mobile: no sideways scroll (setup)', await noOverflow())
await m.screenshot({ path: `${SHOTS}/m2-setup.png`, fullPage: true })
await m.getByRole('link', { name: 'המשך לסקירה' }).tap()
await m.getByRole('heading', { name: 'סקירת הספר' }).waitFor()
await m.waitForFunction(() => [...document.querySelectorAll('img.photo')].filter((i) => i.naturalWidth > 0).length === 3)
check('mobile: no sideways scroll (overview)', await noOverflow())
await m.screenshot({ path: `${SHOTS}/m4-overview.png`, fullPage: true })
await m.goto(BASE + '#/books')
await m.locator('.book-row').waitFor()
await m.screenshot({ path: `${SHOTS}/m5-list.png`, fullPage: true })
const tiny = await m.evaluate(() =>
  [...document.querySelectorAll('main a.btn, main button')].filter((el) => el.checkVisibility() && el.getBoundingClientRect().height < 44).map((e) => e.textContent),
)
check('mobile: buttons ≥44px tall', tiny.length === 0, tiny.join(','))
await page.goto(BASE + '#/books')
await page.locator('.book-row').waitFor().catch(() => {})
await page.screenshot({ path: `${SHOTS}/06-list-desktop.png`, fullPage: true })

check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
