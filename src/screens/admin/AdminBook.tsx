import { useState } from 'react'
import { post, useServerBook } from '../../api/client'
import type { OrderStatus, ServerBook, ServerPage } from '../../shared/api'
import { paths } from '../../routing/router'
import { Notice } from '../../ui/Notice'
import { BookImage } from '../made/common'
import { ORDER_STATUS_LABELS } from '../made/OrderStatusView'
import { STAGE_LABELS, judgeStats } from './adminShared'

/** One book through Tal's eyes: order, characters, and every page with the checker's scores. */
export function AdminBook({ id }: { id: string }) {
  const { book, error, accept } = useServerBook(id)
  if (!book) {
    return (
      <main id="main" className="page">
        {error ? <Notice tone="error" title={error} /> : <p className="muted">טוענים…</p>}
      </main>
    )
  }
  const j = judgeStats(book)
  const reviewed = [book.cover, ...book.pages].filter((p) => p?.illustration.review).length
  const total = book.pages.length + (book.cover ? 1 : 0)
  return (
    <main id="main" className="page admin-book">
      <p className="book-bar-title">
        <a href={paths.admin()} className="back-link">
          כל ההזמנות
        </a>
        <span aria-hidden="true"> / </span>
        <span>{book.title || book.id}</span>
      </p>
      <div className="page-head">
        <div>
          <h1 tabIndex={-1}>{book.titleVocalized || book.title || 'ספר בלי שם עדיין'}</h1>
          <p className="lede">
            {STAGE_LABELS[book.stage]} · גיל {book.readerAge} · {book.vocalized ? 'מנוקד' : 'לא מנוקד'} · עלות ${book.costs.usd.toFixed(2)} (
            {book.costs.images} תמונות, {book.costs.judgeCalls} בדיקות, {book.costs.textCalls} קריאות טקסט)
          </p>
          <p className="field-hint">
            בודק אוטומטי: {j.firstTry}/{j.pages} עמודים עברו בניסיון ראשון, {j.neverPassed} לא עברו אף פעם. בדקת {reviewed}/{total} עמודים.
          </p>
        </div>
        <a className="btn btn-quiet" href={paths.made(book.id, 'book')}>
          לראות כמו הלקוח
        </a>
      </div>

      {book.order && <OrderPanel book={book} accept={accept} />}

      <section className="summary-section" aria-labelledby="a-chars">
        <h2 id="a-chars">הדמויות</h2>
        <div className="admin-chars">
          {book.characters.map((c) => (
            <article key={c.id} className="admin-char">
              <h3>{c.name}</h3>
              <div className="admin-char-imgs">
                {c.photoIds.map((pid) => (
                  <BookImage key={pid} book={book} imageId={pid} alt={`תמונה של ${c.name}`} />
                ))}
                {c.approvedImageId && <BookImage book={book} imageId={c.approvedImageId} alt={`הדיוקן שאושר ל${c.name}`} className="is-approved" />}
              </div>
              <p className="field-hint" dir="ltr">
                {c.description}
              </p>
              <p className="field-hint">
                {c.rounds} סבבי ציור{c.feedback ? ` · בקשת ההורה: ${c.feedback}` : ''}
              </p>
            </article>
          ))}
        </div>
        <p className="field-hint">רעיון ההורה: {book.idea}</p>
      </section>

      <section className="summary-section" aria-labelledby="a-pages">
        <h2 id="a-pages">העמודים</h2>
        <ol className="admin-pages">
          {[book.cover, ...book.pages].map((p) => p && <AdminPage key={p.id} book={book} page={p} accept={accept} />)}
        </ol>
      </section>
    </main>
  )
}

const NEXT: { status: OrderStatus; label: string; tone: string }[] = [
  { status: 'approved-for-print', label: 'אישור להדפסה', tone: 'btn-primary' },
  { status: 'printing', label: 'סימון: בהדפסה', tone: 'btn-secondary' },
  { status: 'shipped', label: 'סימון: נשלח', tone: 'btn-secondary' },
  { status: 'returned-to-customer', label: 'החזרה ללקוח לתיקון', tone: 'btn-quiet' },
]

function OrderPanel({ book, accept }: { book: ServerBook; accept: (b: ServerBook) => void }) {
  const order = book.order!
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const s = order.shipping
  async function set(status: OrderStatus) {
    setBusy(true)
    setError(null)
    try {
      accept(await post(`admin/books/${book.id}/order`, { status, note }))
      setNote('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="summary-section admin-order" aria-labelledby="a-order">
      <h2 id="a-order">
        הזמנה {order.number} · {ORDER_STATUS_LABELS[order.status]}
      </h2>
      <dl className="facts">
        <div>
          <dt>לקוח</dt>
          <dd>
            {s.fullName} · <span dir="ltr">{s.phone}</span> {s.email && <span dir="ltr">· {s.email}</span>}
          </dd>
        </div>
        <div>
          <dt>כתובת</dt>
          <dd>
            {s.street}, {s.city} {s.zip}
          </dd>
        </div>
        <div>
          <dt>עותקים</dt>
          <dd>
            {order.copies} · {order.total} ₪ (דמו)
          </dd>
        </div>
        {s.notes && (
          <div>
            <dt>הערות</dt>
            <dd>{s.notes}</dd>
          </div>
        )}
      </dl>
      <div className="field">
        <label htmlFor="admin-note">הערה ללקוח (תוצג לו במצב ההזמנה)</label>
        <input id="admin-note" type="text" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="row-actions">
        {NEXT.filter((n) => n.status !== order.status).map((n) => (
          <button key={n.status} type="button" className={`btn btn-sm ${n.tone}`} disabled={busy} onClick={() => void set(n.status)}>
            {n.label}
          </button>
        ))}
      </div>
      {error && <Notice tone="error" title={error} />}
      <details>
        <summary>היסטוריה</summary>
        <ul>
          {order.history.map((h, i) => (
            <li key={i}>
              {new Date(h.at).toLocaleString('he-IL')} · {ORDER_STATUS_LABELS[h.status]} {h.note && `· ${h.note}`}
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}

function AdminPage({ book, page, accept }: { book: ServerBook; page: ServerPage; accept: (b: ServerBook) => void }) {
  const ill = page.illustration
  const [note, setNote] = useState(ill.review?.note ?? '')
  const [busy, setBusy] = useState(false)
  const chosen = ill.attempts.find((a) => a.imageId === ill.imageId)
  async function review(verdict: 'approved' | 'rejected' | null) {
    setBusy(true)
    try {
      accept(await post(`admin/books/${book.id}/pages/${page.id}/review`, { verdict, note }))
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className={`admin-page ${ill.review ? `is-${ill.review.verdict}` : ''}`}>
      <div className="admin-page-art">
        {ill.imageId ? <BookImage book={book} imageId={ill.imageId} alt={`עמוד ${page.number}`} original /> : <span className="making-empty">אין ציור</span>}
      </div>
      <div className="admin-page-side">
        <p className="page-num">
          {page.number === 0 ? 'כריכה' : `עמוד ${page.number}`} {ill.outdated && <span className="tag">הטקסט השתנה</span>}
        </p>
        <p className="page-text">{page.text}</p>
        <details>
          <summary>תיאור הסצנה למאייר</summary>
          <p dir="ltr" className="field-hint">
            {page.scene} {page.extras && `[extras: ${page.extras}]`}
          </p>
        </details>
        <ul className="judge-list" aria-label="ניסיונות ובדיקות">
          {ill.attempts.map((a, i) => (
            <li key={a.imageId} className={a.imageId === ill.imageId ? 'is-chosen' : ''}>
              <span>
                ניסיון {i + 1}
                {a === chosen ? ' (נבחר)' : ''}:
              </span>{' '}
              {a.judge?.error ? (
                <span>הבודק נכשל</span>
              ) : (
                <>
                  <strong>{a.judge?.pass ? 'עבר' : 'נכשל'}</strong>{' '}
                  {Object.entries(a.judge?.scores ?? {})
                    .map(([k, v]) => `${k} ${v}/10`)
                    .join(', ')}
                  {a.judge?.extra.length ? ` · דמויות עודפות: ${a.judge.extra.join(', ')}` : ''}
                  {a.judge?.problems ? ` · ${a.judge.problems}` : ''}
                </>
              )}
            </li>
          ))}
        </ul>
        <div className="field">
          <label htmlFor={`rn-${page.id}`}>ההערה שלך</label>
          <input id={`rn-${page.id}`} type="text" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className="row-actions">
          <button type="button" className={`btn btn-sm ${ill.review?.verdict === 'approved' ? 'btn-primary' : 'btn-quiet'}`} disabled={busy} aria-pressed={ill.review?.verdict === 'approved'} onClick={() => void review('approved')}>
            ✓ תקין
          </button>
          <button type="button" className={`btn btn-sm ${ill.review?.verdict === 'rejected' ? 'btn-danger' : 'btn-quiet'}`} disabled={busy} aria-pressed={ill.review?.verdict === 'rejected'} onClick={() => void review('rejected')}>
            ✗ לא תקין
          </button>
          {ill.review && (
            <button type="button" className="link-btn" disabled={busy} onClick={() => void review(null)}>
              ניקוי
            </button>
          )}
        </div>
      </div>
    </li>
  )
}
