import { useState } from 'react'
import type { PageEditMode, ServerBook, ServerPage } from '../../shared/api'
import { paths } from '../../routing/router'
import { Notice } from '../../ui/Notice'
import { BookImage, JobBar, useAction, type Accept } from './common'

/** Step 3: the whole book, page by page. Edit text, redraw pictures, then order. */
export function BookReview({ book, accept }: { book: ServerBook; accept: Accept; reload: () => void }) {
  const readOnly = book.order !== null && book.order.status !== 'returned-to-customer'
  const running = book.job?.status === 'running'
  const notReady = [book.cover, ...book.pages].filter((p) => !p || p.illustration.status !== 'ready').length
  const outdated = book.pages.filter((p) => p.illustration.outdated).length

  return (
    <div className="step">
      <header className="step-head review-head">
        <div>
          <h1 tabIndex={-1}>{book.titleVocalized || book.title}</h1>
          <p className="lede">
            {readOnly
              ? 'הספר הוזמן. כך הוא ייראה.'
              : 'קראו בנחת. אפשר לשנות כל משפט, לבקש ציור חדש לכל עמוד, ורק כשהכל מרגיש נכון, להזמין.'}
          </p>
        </div>
        {!readOnly && (
          <a className={`btn btn-primary btn-lg ${running || notReady ? 'is-disabled' : ''}`} href={running || notReady ? undefined : paths.made(book.id, 'order')} aria-disabled={running || notReady > 0}>
            הספר מוכן, להזמנה
          </a>
        )}
      </header>

      {book.order?.status === 'returned-to-customer' && (
        <Notice tone="warning" title="ההזמנה הוחזרה אליכם לתיקון">
          <p>{book.order.adminNote || 'יש כמה דברים לשפר לפני ההדפסה.'}</p>
        </Notice>
      )}
      <JobBar book={book} accept={accept} />
      {outdated > 0 && !readOnly && (
        <Notice tone="info" title={`${outdated === 1 ? 'עמוד אחד השתנה' : `${outdated} עמודים השתנו`} מאז שצוירו`}>
          <p>הטקסט כבר לא בדיוק מתאים לציור. אפשר לצייר אותם מחדש, או להשאיר אם זה בסדר לכם. העמודים מסומנים למטה.</p>
        </Notice>
      )}

      {book.cover && <Cover book={book} page={book.cover} accept={accept} readOnly={readOnly} />}
      <ol className="book-pages">
        {book.pages.map((p) => (
          <PageCard key={p.id} book={book} page={p} accept={accept} readOnly={readOnly} />
        ))}
      </ol>

      {!readOnly && (
        <div className="form-footer">
          <a className={`btn btn-primary btn-lg ${running || notReady ? 'is-disabled' : ''}`} href={running || notReady ? undefined : paths.made(book.id, 'order')} aria-disabled={running || notReady > 0}>
            הספר מוכן, להזמנה
          </a>
          {notReady > 0 && <p className="field-hint">יש עמודים שעוד אין להם ציור.</p>}
        </div>
      )}
    </div>
  )
}

function Cover({ book, page, accept, readOnly }: { book: ServerBook; page: ServerPage; accept: Accept; readOnly: boolean }) {
  return (
    <section className="cover-card" aria-label="הכריכה">
      <div className="cover-art">
        {page.illustration.imageId ? <BookImage book={book} imageId={page.illustration.imageId} alt="איור הכריכה" /> : <span className="making-empty" />}
        <p className="cover-title" aria-hidden="true">
          {book.titleVocalized || book.title}
        </p>
      </div>
      <div className="page-side">
        <p className="page-num">כריכה</p>
        <p className="field-hint">את שם הספר אנחנו מדפיסים מעל הציור, כך שהאותיות תמיד חדות ונכונות.</p>
        {!readOnly && <Redraw book={book} page={page} accept={accept} />}
      </div>
    </section>
  )
}

function PageCard({ book, page, accept, readOnly }: { book: ServerBook; page: ServerPage; accept: Accept; readOnly: boolean }) {
  const [editing, setEditing] = useState(false)
  const ill = page.illustration
  return (
    <li className="page-card" aria-label={`עמוד ${page.number}`}>
      <div className="page-art">
        {ill.imageId ? (
          <BookImage book={book} imageId={ill.imageId} alt={`איור לעמוד ${page.number}`} />
        ) : (
          <span className="making-empty">{ill.status === 'failed' ? 'הציור נכשל' : 'מציירים…'}</span>
        )}
        {ill.status === 'generating' && <span className="art-badge">מציירים מחדש…</span>}
        {ill.outdated && <span className="art-badge art-badge-warn">הטקסט השתנה מאז הציור</span>}
      </div>
      <div className="page-side">
        <p className="page-num">עמוד {page.number}</p>
        {editing ? (
          <TextEditor book={book} page={page} accept={accept} onDone={() => setEditing(false)} />
        ) : (
          <>
            <p className="page-text" lang="he">
              {page.text}
            </p>
            {!readOnly && (
              <div className="row-actions">
                <button type="button" className="btn btn-quiet btn-sm" disabled={book.job?.status === 'running'} onClick={() => setEditing(true)}>
                  עריכת הטקסט
                </button>
              </div>
            )}
          </>
        )}
        {!readOnly && !editing && <Redraw book={book} page={page} accept={accept} />}
      </div>
    </li>
  )
}

function TextEditor({ book, page, accept, onDone }: { book: ServerBook; page: ServerPage; accept: Accept; onDone: () => void }) {
  const [text, setText] = useState(page.plainText)
  const [mode, setMode] = useState<PageEditMode>('preserve-rest')
  const { run, pending, error } = useAction(accept)
  const isLast = page.number === book.pages.length
  return (
    <div className="text-editor">
      <div className="field">
        <label htmlFor={`t-${page.id}`}>הטקסט של עמוד {page.number}</label>
        <textarea id={`t-${page.id}`} rows={4} value={text} onChange={(e) => setText(e.target.value)} />
        {book.vocalized && <p className="field-hint">כתבו בלי ניקוד. אנחנו ננקד מחדש אחרי השמירה.</p>}
      </div>
      {!isLast && (
        <fieldset className="choice-group">
          <legend>ומה עם שאר הספר?</legend>
          <div className="choices">
            <label className="choice">
              <input type="radio" name={`m-${page.id}`} checked={mode === 'preserve-rest'} onChange={() => setMode('preserve-rest')} />
              <span className="choice-text">
                <span className="choice-title">לשנות רק את העמוד הזה</span>
              </span>
            </label>
            <label className="choice">
              <input type="radio" name={`m-${page.id}`} checked={mode === 'revise-rest'} onChange={() => setMode('revise-rest')} />
              <span className="choice-text">
                <span className="choice-title">לעדכן גם את המשך העלילה בהתאם</span>
                <span className="choice-hint">העמודים הבאים ייכתבו מחדש כך שיתאימו לשינוי. ציורים שכבר לא מתאימים יסומנו.</span>
              </span>
            </label>
          </div>
        </fieldset>
      )}
      {error && (
        <Notice tone="error" title="לא נשמר">
          <p>{error}</p>
        </Notice>
      )}
      <div className="row-actions">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!text.trim() || !!pending}
          onClick={async () => {
            if (await run('save', `books/${book.id}/pages/${page.id}/text`, { text, mode })) onDone()
          }}
        >
          {pending ? 'שומרים…' : 'שמירה'}
        </button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={onDone}>
          ביטול
        </button>
      </div>
    </div>
  )
}

function Redraw({ book, page, accept }: { book: ServerBook; page: ServerPage; accept: Accept }) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const { run, pending, error } = useAction(accept)
  const ill = page.illustration
  const running = book.job?.status === 'running'
  const label = page.number === 0 ? 'הכריכה' : `עמוד ${page.number}`
  return (
    <div className="redraw">
      {ill.attempts.length > 1 && (
        <div className="attempts">
          <p className="field-hint">גרסאות של הציור (לחצו כדי לבחור):</p>
          <ul>
            {ill.attempts.map((a, i) => (
              <li key={a.imageId}>
                <button
                  type="button"
                  className={`attempt ${a.imageId === ill.imageId ? 'is-chosen' : ''}`}
                  aria-pressed={a.imageId === ill.imageId}
                  disabled={running || !!pending}
                  onClick={() => void run('choose', `books/${book.id}/pages/${page.id}/choose`, { imageId: a.imageId })}
                >
                  <BookImage book={book} imageId={a.imageId} alt={`גרסה ${i + 1} של ${label}`} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!open ? (
        <button type="button" className="link-btn" disabled={running} onClick={() => setOpen(true)}>
          {ill.status === 'failed' ? 'לנסות לצייר שוב' : ill.outdated ? 'לצייר מחדש לפי הטקסט החדש' : 'לבקש ציור אחר'}
        </button>
      ) : (
        <div className="field redo-form">
          <label htmlFor={`n-${page.id}`}>
            מה לשנות בציור? <span className="optional">(לא חובה)</span>
          </label>
          <input
            id={`n-${page.id}`}
            type="text"
            value={note}
            placeholder="למשל: שהכלב יהיה ליד הילדה, שיהיה לילה"
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="row-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={running || !!pending}
              onClick={async () => {
                if (await run('redraw', `books/${book.id}/pages/${page.id}/redraw`, { note })) setOpen(false)
              }}
            >
              {pending ? 'שולחים…' : 'ציירו מחדש'}
            </button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setOpen(false)}>
              ביטול
            </button>
          </div>
        </div>
      )}
      {error && (
        <Notice tone="error" title="זה לא עבד">
          <p>{error}</p>
        </Notice>
      )}
    </div>
  )
}
