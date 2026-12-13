/**
 * The book as a book: two open pages (text on the right, picture on the left),
 * turned like paper. A Hebrew book turns from left to right, so "next" lifts the
 * left page over to the right side.
 *
 * View 0 is the closed cover (on the left half, spine in the middle);
 * view i is the spread of story page i.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { isLocked, type ServerBook, type ServerPage } from '../../shared/api'
import { BookImage } from './common'

const FLIP_MS = 750

interface Flip {
  from: number
  to: number
  dir: 'next' | 'prev'
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function BookViewer({
  book,
  view,
  onView,
}: {
  book: ServerBook
  view: number
  onView: (v: number) => void
}) {
  const last = book.pages.length
  const [flip, setFlip] = useState<Flip | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const swipeX = useRef<number | null>(null)

  const go = useCallback(
    (to: number) => {
      if (to < 0 || to > last || to === view || flip) return
      if (reducedMotion() || Math.abs(to - view) > 1) {
        onView(to)
        return
      }
      setFlip({ from: view, to, dir: to > view ? 'next' : 'prev' })
      timer.current = window.setTimeout(() => {
        onView(to)
        setFlip(null)
      }, FLIP_MS)
    },
    [view, last, flip, onView],
  )
  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Arrow keys turn pages anywhere on the screen, except while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]')) return
      // In a Hebrew book "forward" is to the left.
      if (e.key === 'ArrowLeft') go(view + 1)
      if (e.key === 'ArrowRight') go(view - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, view])

  const left = (v: number): ReactNode => (v === 0 ? <CoverFace book={book} /> : <ArtFace book={book} page={book.pages[v - 1]} />)
  const right = (v: number): ReactNode => (v === 0 ? null : <TextFace page={book.pages[v - 1]} />)

  // What lies flat under the turning leaf.
  const under = flip
    ? flip.dir === 'next'
      ? { l: left(flip.to), r: right(flip.from) }
      : { l: left(flip.from), r: right(flip.to) }
    : { l: left(view), r: right(view) }

  const label = view === 0 ? 'כריכה' : `עמוד ${view} מתוך ${last}`

  return (
    <section
      className="bv"
      aria-roledescription="ספר"
      aria-label="הספר"
    >
      <div
        className={`bv-book ${view === 0 && !flip ? 'is-closed' : ''}`}
        dir="ltr"
        onPointerDown={(e) => (swipeX.current = e.clientX)}
        onPointerUp={(e) => {
          if (swipeX.current === null) return
          const dx = e.clientX - swipeX.current
          swipeX.current = null
          if (dx > 50) go(view + 1) // swipe right = forward in a right-to-left book
          if (dx < -50) go(view - 1)
        }}
      >
        {/* The book frame is laid out left-to-right (a Hebrew book opens leftwards), but everything printed on the pages is Hebrew:
            each page gets dir="rtl" back, or punctuation like "!" jumps to the wrong end of a line. */}
        <div className="bv-half bv-left" dir="rtl">{under.l}</div>
        <div className="bv-half bv-right" dir="rtl">{under.r}</div>
        {flip && (
          <div className={`bv-leaf bv-leaf-${flip.dir}`} aria-hidden="true">
            <div className="bv-face bv-front" dir="rtl">{flip.dir === 'next' ? left(flip.from) : right(flip.from)}</div>
            <div className="bv-face bv-back" dir="rtl">{flip.dir === 'next' ? right(flip.to) : left(flip.to)}</div>
          </div>
        )}
        <span className="bv-spine" aria-hidden="true" />
      </div>
      {/* Narrow screens: one page at a time, picture above text. */}
      <div className="bv-mobile" key={view}>
        {left(view)}
        {right(view)}
      </div>

      <div className="bv-controls">
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => go(view - 1)} disabled={view === 0 || !!flip}>
          → הקודם
        </button>
        <p className="bv-where" aria-live="polite">
          {label}
        </p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => go(view + 1)} disabled={view === last || !!flip}>
          {view === 0 ? 'פתיחת הספר' : 'הבא'} ←
        </button>
      </div>
      <ol className="bv-thumbs" aria-label="מעבר לעמוד">
        {[0, ...book.pages.map((p) => p.number)].map((n) => {
          const p = n === 0 ? book.cover : book.pages[n - 1]
          const locked = !!p && isLocked(book, p)
          const outdated = !locked && p?.illustration.outdated
          return (
            <li key={n}>
              <button
                type="button"
                className={`bv-thumb ${n === view ? 'is-current' : ''} ${outdated ? 'is-outdated' : ''} ${locked ? 'is-locked' : ''}`}
                aria-current={n === view ? 'page' : undefined}
                aria-label={n === 0 ? 'כריכה' : `עמוד ${n}${outdated ? ' (הטקסט השתנה)' : locked ? ' (יצויר אחרי ההזמנה)' : ''}`}
                onClick={() => go(n)}
              >
                {p?.illustration.imageId ? <BookImage book={book} imageId={p.illustration.imageId} alt="" /> : <span aria-hidden="true">{locked ? '🔒' : ''}</span>}
                <span className="bv-thumb-n">{n === 0 ? 'כריכה' : n}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function CoverFace({ book }: { book: ServerBook }) {
  const cover = book.cover
  return (
    <div className="bv-cover">
      {cover?.illustration.imageId ? <BookImage book={book} imageId={cover.illustration.imageId} alt="איור הכריכה" /> : <span className="making-empty" />}
      <p className="bv-cover-title">{book.titleVocalized || book.title}</p>
    </div>
  )
}

function ArtFace({ book, page }: { book: ServerBook; page: ServerPage }) {
  const ill = page.illustration
  return (
    <div className="bv-art">
      {isLocked(book, page) ? (
        <span className="making-empty bv-locked">
          <span aria-hidden="true">🔒</span> הציור הזה מחכה להזמנה
        </span>
      ) : ill.imageId ? (
        <BookImage book={book} imageId={ill.imageId} alt={`איור לעמוד ${page.number}`} />
      ) : (
        <span className="making-empty">{ill.status === 'failed' ? 'הציור נכשל' : 'מציירים…'}</span>
      )}
      {ill.status === 'generating' && <span className="art-badge">מציירים מחדש…</span>}
      {ill.outdated && <span className="art-badge art-badge-warn">הטקסט השתנה מאז הציור</span>}
    </div>
  )
}

function TextFace({ page }: { page: ServerPage }) {
  return (
    <div className="bv-text" dir="rtl">
      <p lang="he">{page.text}</p>
      <span className="bv-num">{page.number}</span>
    </div>
  )
}
