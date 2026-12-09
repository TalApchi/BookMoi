import { useEffect } from 'react'
import { useServerBook } from '../../api/client'
import type { BookStage, ServerBook } from '../../shared/api'
import { navigate, paths, type MadeSection } from '../../routing/router'
import { Notice } from '../../ui/Notice'
import { BookReview } from './BookReview'
import { CharacterApproval } from './CharacterApproval'
import { Checkout } from './Checkout'
import { OrderStatusView } from './OrderStatusView'
import { StoryStep } from './StoryStep'

const STEPS: { section: MadeSection; label: string }[] = [
  { section: 'characters', label: 'אישור הדמויות' },
  { section: 'story', label: 'הסיפור' },
  { section: 'book', label: 'עריכת הספר' },
  { section: 'order', label: 'הזמנה' },
]

const ORDER: BookStage[] = ['characters', 'story', 'writing', 'illustrating', 'review', 'ordered']
const reached = (book: ServerBook, stage: BookStage) => ORDER.indexOf(book.stage) >= ORDER.indexOf(stage)

/** Which steps the parent may open, given how far the book got. */
export function sectionOpen(book: ServerBook, section: MadeSection): boolean {
  switch (section) {
    case 'characters':
      return true
    case 'story':
      return reached(book, 'story')
    case 'book':
      return reached(book, 'review')
    case 'order':
      return book.stage === 'review' && book.order === null
    case 'status':
      return book.order !== null
  }
}

function stepDone(book: ServerBook, section: MadeSection): boolean {
  if (section === 'characters') return reached(book, 'story')
  if (section === 'story') return reached(book, 'review')
  if (section === 'book') return book.stage === 'ordered'
  return book.order !== null
}

export function homeSection(book: ServerBook): MadeSection {
  if (book.stage === 'characters') return 'characters'
  if (book.stage === 'review') return 'book'
  if (book.stage === 'ordered') return 'status'
  return 'story'
}

/** A book after "create": loads it from the server and shows the right step. */
export function MadeShell({ id, section }: { id: string; section: MadeSection }) {
  const { book, error, accept, reload } = useServerBook(id)

  // A step that is not open yet (or any more) sends the parent to where the book is now.
  useEffect(() => {
    if (book && !sectionOpen(book, section)) navigate(paths.made(book.id, homeSection(book)))
  }, [book, section])

  if (!book) {
    return (
      <main id="main" className="page">
        {error ? (
          <Notice tone="error" title="לא הצלחנו לטעון את הספר">
            <p>{error}</p>
          </Notice>
        ) : (
          <p className="muted">פותחים את הספר…</p>
        )}
      </main>
    )
  }

  const hero = book.characters.find((c) => c.role === 'protagonist')
  const title = book.title || (hero ? `הספר של ${hero.name}` : 'הספר')
  return (
    <main id="main" className="page page-book">
      <div className="book-bar">
        <p className="book-bar-title">
          <a href={paths.books()} className="back-link">
            הספרים שלי
          </a>
          <span aria-hidden="true"> / </span>
          <span>{title}</span>
        </p>
        {book.order && <span className="tag">הזמנה {book.order.number}</span>}
      </div>
      <nav className="book-nav" aria-label="שלבי הספר">
        <ol>
          {STEPS.map((step, i) => {
            const isCurrent = step.section === section || (step.section === 'order' && section === 'status')
            const open = sectionOpen(book, step.section) || (step.section === 'order' && book.order !== null)
            const href = step.section === 'order' && book.order ? paths.made(book.id, 'status') : paths.made(book.id, step.section)
            const done = !isCurrent && stepDone(book, step.section)
            return (
              <li key={step.section} className={isCurrent ? 'is-current' : done ? 'is-done' : open ? '' : 'is-later'}>
                {open ? (
                  <a href={href} aria-current={isCurrent ? 'step' : undefined}>
                    <span className="step-dot" aria-hidden="true">
                      {done ? '✓' : i + 1}
                    </span>
                    {step.label}
                  </a>
                ) : (
                  <span className="step-later">
                    <span className="step-dot" aria-hidden="true">
                      {i + 1}
                    </span>
                    {step.label}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      </nav>
      {error && (
        <Notice tone="warning" title="החיבור לשרת נקטע לרגע">
          <p>{error} ננסה שוב אוטומטית.</p>
        </Notice>
      )}
      {section === 'characters' && <CharacterApproval book={book} accept={accept} />}
      {section === 'story' && <StoryStep book={book} accept={accept} />}
      {section === 'book' && <BookReview book={book} accept={accept} reload={reload} />}
      {section === 'order' && <Checkout book={book} accept={accept} />}
      {section === 'status' && <OrderStatusView book={book} />}
    </main>
  )
}
