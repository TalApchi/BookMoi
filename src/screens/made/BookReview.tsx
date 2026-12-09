import { useEffect, useState } from 'react'
import { BookViewer } from './BookViewer'
import { isLocked, isPaid, PREVIEW_REDRAWS, type PageEditMode, type ServerBook, type ServerPage } from '../../shared/api'
import { paths } from '../../routing/router'
import { Notice } from '../../ui/Notice'
import { BookImage, JobBar, useAction, type Accept } from './common'
import { navigate } from '../../routing/router'

/** Step 3: the whole book, page by page. Edit text, redraw pictures, then order. */
export function BookReview({ book, accept }: { book: ServerBook; accept: Accept; reload: () => void }) {
  const [view, setView] = useState(0)
  const [editing, setEditing] = useState(false)
  const current = view === 0 ? book.cover : book.pages[view - 1]
  useEffect(() => setEditing(false), [view])
  const paid = isPaid(book)
  const readOnly = paid && book.order!.status !== 'paid-editing' && book.order!.status !== 'returned-to-customer'
  const running = book.job?.status === 'running'
  const pages = [book.cover, ...book.pages]
  const locked = book.pages.filter((p) => isLocked(book, p)).length
  const notReady = pages.filter((p) => !p || p.illustration.status !== 'ready').length
  const outdated = book.pages.filter((p) => p.illustration.outdated && !isLocked(book, p)).length
  const { run, pending, error } = useAction(accept)

  // Before payment: a free taste. After: draw the rest, edit, and send to print.
  const action = !paid ? (
    <a className={`btn btn-primary btn-lg ${running ? 'is-disabled' : ''}`} href={running ? undefined : paths.made(book.id, 'order')} aria-disabled={running}>
      אהבתי, להזמנה
    </a>
  ) : (
    <button
      type="button"
      className="btn btn-primary btn-lg"
      disabled={running || notReady > 0 || !!pending}
      onClick={async () => {
        if (await run('submit', `books/${book.id}/submit`, {})) navigate(paths.made(book.id, 'status'))
      }}
    >
      {pending ? 'שולחים…' : 'הכל מושלם, לשלוח להדפסה'}
    </button>
  )

  return (
    <div className="step">
      <header className="step-head review-head">
        <div>
          <h1 tabIndex={-1}>{book.titleVocalized || book.title}</h1>
          <p className="lede">
            {readOnly
              ? 'הספר נשלח להדפסה. כך הוא ייראה.'
              : !paid
                ? 'זו טעימה: כל הסיפור כתוב, והכריכה ועמודים ראשונים כבר מצוירים. שאר העמודים יצוירו מיד אחרי ההזמנה.'
                : 'קראו בנחת. אפשר לשנות כל משפט ולבקש ציור חדש לכל עמוד, ורק כשהכל מרגיש נכון, לשלוח להדפסה.'}
          </p>
        </div>
        {!readOnly && action}
      </header>

      {!paid && (
        <Notice tone="info" title="למה רק חלק מהעמודים מצוירים?">
          <p>
            כל ציור נבדק אצלנו מול התמונות שהעליתם, וזה לוקח זמן ומשאבים. לכן לפני ההזמנה מציירים טעימה ({pages.length - locked - 1} עמודים וכריכה, עם
            סימן מים), ואחרי ההזמנה את כל השאר בלי סימן. אפשר לערוך את הטקסט של כל הספר כבר עכשיו, ולבקש עד {PREVIEW_REDRAWS} ציורים חוזרים בטעימה
            {book.previewRedraws ? ` (נוצלו ${book.previewRedraws})` : ''}. אחרי ההזמנה עדיין אפשר לתקן הכל לפני ההדפסה, ואם הדמיון לא מוצלח מחזירים את הכסף.
          </p>
        </Notice>
      )}
      {paid && book.order!.status === 'paid-editing' && (
        <Notice tone="info" title={`ההזמנה ${book.order!.number} התקבלה`}>
          <p>
            {notReady > 0
              ? 'מציירים עכשיו את שאר העמודים. אפשר לעיין ולערוך בזמן הזה.'
              : 'כל העמודים מצוירים. עברו על הספר, תקנו מה שצריך, וכשהכל מושלם לחצו "לשלוח להדפסה".'}
          </p>
        </Notice>
      )}
      {book.order?.status === 'returned-to-customer' && (
        <Notice tone="warning" title="ההזמנה הוחזרה אליכם לתיקון">
          <p>{book.order.adminNote || 'יש כמה דברים לשפר לפני ההדפסה.'}</p>
        </Notice>
      )}
      {error && (
        <Notice tone="error" title="לא נשלח">
          <p>{error}</p>
        </Notice>
      )}
      <JobBar book={book} accept={accept} />
      {outdated > 0 && !readOnly && (
        <Notice tone="info" title={`${outdated === 1 ? 'עמוד אחד השתנה' : `${outdated} עמודים השתנו`} מאז שצוירו`}>
          <p>הטקסט כבר לא בדיוק מתאים לציור. אפשר לצייר אותם מחדש, או להשאיר אם זה בסדר לכם. העמודים מסומנים ברשימת העמודים שמתחת לספר.</p>
        </Notice>
      )}

      <BookViewer book={book} view={view} onView={setView} />

      {!readOnly && current && (
        <section className="page-tools" aria-label={view === 0 ? 'עריכת הכריכה' : `עריכת עמוד ${view}`}>
          <h2 className="page-num">{view === 0 ? 'הכריכה' : `עמוד ${view}`}</h2>
          {view > 0 &&
            (editing ? (
              <TextEditor key={current.id} book={book} page={current} accept={accept} onDone={() => setEditing(false)} />
            ) : (
              <div className="row-actions">
                <button type="button" className="btn btn-quiet btn-sm" disabled={running} onClick={() => setEditing(true)}>
                  עריכת הטקסט
                </button>
              </div>
            ))}
          {view === 0 && <p className="field-hint">את שם הספר אנחנו מדפיסים מעל הציור, כך שהאותיות תמיד חדות ונכונות.</p>}
          {!editing &&
            (isLocked(book, current) ? (
              <p className="field-hint">הציור של העמוד הזה יצויר אחרי ההזמנה.</p>
            ) : (
              <Redraw key={`r-${current.id}`} book={book} page={current} accept={accept} />
            ))}
        </section>
      )}

      {!readOnly && (
        <div className="form-footer">
          {action}
          {paid && notReady > 0 && <p className="field-hint">יש עמודים שעוד אין להם ציור.</p>}
        </div>
      )}
    </div>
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
  // Only versions that passed the likeness check (plus the one in the book) are offered.
  const shown = ill.attempts.filter((a) => a.judge?.pass || a.imageId === ill.imageId)
  const running = book.job?.status === 'running'
  const outOfFree = !isPaid(book) && (book.previewRedraws ?? 0) >= PREVIEW_REDRAWS
  const label = page.number === 0 ? 'הכריכה' : `עמוד ${page.number}`
  return (
    <div className="redraw">
      {shown.length > 1 && (
        <div className="attempts">
          <p className="field-hint">גרסאות של הציור (לחצו כדי לבחור):</p>
          <ul>
            {shown.map((a, i) => (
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
      {outOfFree ? (
        <p className="field-hint">נוצלו הציורים החוזרים של הטעימה. אחרי ההזמנה אפשר לבקש עוד.</p>
      ) : !open ? (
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
