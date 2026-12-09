import { useState } from 'react'
import { DEMO_PRICES, orderTotal, type ServerBook, type Shipping } from '../../shared/api'
import { navigate, paths } from '../../routing/router'
import { Notice } from '../../ui/Notice'
import { BookImage, useAction, type Accept } from './common'

const FIELDS: { key: keyof Shipping; label: string; required?: boolean; type?: string; auto?: string; wide?: boolean }[] = [
  { key: 'fullName', label: 'שם מלא', required: true, auto: 'name' },
  { key: 'phone', label: 'טלפון', required: true, type: 'tel', auto: 'tel' },
  { key: 'email', label: 'אימייל', type: 'email', auto: 'email' },
  { key: 'street', label: 'רחוב ומספר בית', required: true, auto: 'street-address', wide: true },
  { key: 'city', label: 'עיר', required: true, auto: 'address-level2' },
  { key: 'zip', label: 'מיקוד', auto: 'postal-code' },
  { key: 'notes', label: 'הערות לשליח', wide: true },
]

const shekel = (n: number) => `${n.toLocaleString('he-IL')} ₪`

/** Demo checkout: real form, example prices, no payment is taken. */
export function Checkout({ book, accept }: { book: ServerBook; accept: Accept }) {
  const [shipping, setShipping] = useState<Shipping>(
    book.order?.shipping ?? { fullName: '', phone: '', email: '', street: '', city: '', zip: '', notes: '' },
  )
  const [copies, setCopies] = useState(book.order?.copies ?? 1)
  const { run, pending, error } = useAction(accept)
  const missing = FIELDS.filter((f) => f.required && !shipping[f.key].trim())

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (missing.length) return
    if (await run('order', `books/${book.id}/order`, { shipping, copies })) navigate(paths.made(book.id, 'book'))
  }

  return (
    <div className="step">
      <header className="step-head">
        <h1 tabIndex={-1}>הזמנה</h1>
        <p className="lede">מיד אחרי ההזמנה מציירים את כל שאר העמודים. אחר כך עוד אפשר לערוך הכל, ורק כשתאשרו הספר עובר לבדיקה אנושית ולדפוס. כריכה קשה, נשלח עד הבית.</p>
      </header>
      <Notice tone="info" title="גרסת הדמו: אין תשלום אמיתי">
        <p>המחירים לדוגמה. לחיצה על "תשלום והזמנה" יוצרת הזמנה במערכת ומציירת את שאר הספר, בלי לחייב אף אחד ובלי לשלוח לדפוס.</p>
      </Notice>
      <form className="checkout" onSubmit={(e) => void submit(e)} noValidate>
        <section className="form-section" aria-labelledby="ship-h">
          <h2 id="ship-h" className="section-title">
            לאן לשלוח
          </h2>
          <div className="ship-grid">
            {FIELDS.map((f) => (
              <div key={f.key} className={`field ${f.wide ? 'field-wide' : ''}`}>
                <label htmlFor={`s-${f.key}`}>
                  {f.label} {!f.required && <span className="optional">(לא חובה)</span>}
                </label>
                <input
                  id={`s-${f.key}`}
                  type={f.type ?? 'text'}
                  autoComplete={f.auto}
                  required={f.required}
                  dir={f.type === 'email' || f.type === 'tel' ? 'ltr' : undefined}
                  value={shipping[f.key]}
                  onChange={(e) => setShipping({ ...shipping, [f.key]: e.target.value })}
                />
              </div>
            ))}
          </div>
        </section>

        <aside className="order-summary" aria-labelledby="sum-h">
          <h2 id="sum-h">הסיכום</h2>
          <div className="summary-book">
            {book.cover?.illustration.imageId && <BookImage book={book} imageId={book.cover.illustration.imageId} alt="" />}
            <div>
              <p className="summary-title">{book.titleVocalized || book.title}</p>
              <p className="field-hint">
                {book.pages.length} עמודי סיפור + כריכה · כריכה קשה
              </p>
            </div>
          </div>
          <div className="field">
            <label htmlFor="copies">כמה עותקים?</label>
            <select id="copies" value={copies} onChange={(e) => setCopies(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <dl className="price-list">
            <div>
              <dt>ספר ראשון</dt>
              <dd>{shekel(DEMO_PRICES.unit)}</dd>
            </div>
            {copies > 1 && (
              <div>
                <dt>עוד {copies - 1} עותקים</dt>
                <dd>{shekel((copies - 1) * DEMO_PRICES.extraCopy)}</dd>
              </div>
            )}
            <div>
              <dt>משלוח עד הבית</dt>
              <dd>{shekel(DEMO_PRICES.shipping)}</dd>
            </div>
            <div className="price-total">
              <dt>סה"כ</dt>
              <dd>{shekel(orderTotal(copies))}</dd>
            </div>
          </dl>
          {error && (
            <Notice tone="error" title="ההזמנה לא נשלחה">
              <p>{error}</p>
            </Notice>
          )}
          {missing.length > 0 && <p className="field-hint">חסר: {missing.map((f) => f.label).join(', ')}</p>}
          <button type="submit" className="btn btn-primary btn-lg" disabled={missing.length > 0 || !!pending}>
            {pending ? 'שולחים…' : 'תשלום והזמנה (ללא חיוב)'}
          </button>
          <a className="link-quiet" href={paths.made(book.id, 'book')}>
            חזרה לטעימה
          </a>
        </aside>
      </form>
    </div>
  )
}
