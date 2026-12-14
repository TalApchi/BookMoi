import { useEffect, useState } from 'react'
import { bookImage } from '../../api/client'
import { paths } from '../../routing/router'
import type { ServerBook } from '../../shared/api'
import { SAMPLE_BOOKS } from '../../samples'
import { useCreateBook } from '../../hooks/useCreateBook'
import { BookViewer } from '../made/BookViewer'

const kindLabel = (kind: string | null, she: boolean) =>
  kind === 'pet' ? 'חיית מחמד' : kind === 'adult' ? (she ? 'מבוגרת' : 'מבוגר') : kind === 'fictional' ? 'דמות' : she ? 'ילדה' : 'ילד'

/** A homepage sample, read like a finished book: the photos it started from, then every page. */
export function SampleBookScreen({ slug }: { slug: string }) {
  const meta = SAMPLE_BOOKS.find((s) => s.slug === slug)
  const [book, setBook] = useState<ServerBook | null>(null)
  const [failed, setFailed] = useState(false)
  const [view, setView] = useState(0)
  const { create, creating } = useCreateBook()

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}samples/books/${slug}/book.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((b: ServerBook) => {
        setBook(b)
        document.title = `${b.title} · ספר ילדים אישי לדוגמה · בדמותי`
      })
      .catch(() => setFailed(true))
    return () => {
      document.title = 'ספר ילדים אישי עם הילד שלכם בתור הגיבור | בדמותי'
    }
  }, [slug])

  if (failed) {
    return (
      <main id="main" className="page">
        <h1 tabIndex={-1}>הספר הזה לא נמצא</h1>
        <a className="btn btn-quiet" href={paths.home()}>
          חזרה לדף הבית
        </a>
      </main>
    )
  }

  return (
    <main id="main" className="page sample-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">ספר לדוגמה{book ? ` · לגילאי ${book.readerAge}` : ''}</p>
          <h1 tabIndex={-1}>{book ? book.titleVocalized || book.title : meta?.title ?? 'טוענים…'}</h1>
          <p className="lede">
            ככה נראה ספר אמיתי שלנו, מהכריכה ועד העמוד האחרון. הדמויות בדויות: גם ה"תמונות" שלהן נוצרו במחשב. כל השאר, הסיפור, הניקוד
            והאיורים, נעשה בדיוק כמו בספר שתזמינו, בלי שום ליטוש ידני.
          </p>
        </div>
        <a className="btn btn-quiet" href={paths.home()}>
          → לכל הדוגמאות
        </a>
      </div>

      {book && (
        <>
          <section className="sample-cast" aria-label="מהתמונה לדמות">
            {book.characters.map((c) => (
              <figure key={c.id} className="sample-cast-item">
                <div className="sample-cast-pair">
                  {c.photoIds[0] && <img src={bookImage(book.id, c.photoIds[0])} alt={`ה"תמונה" של ${c.name}`} loading="lazy" />}
                  <span aria-hidden="true">←</span>
                  {c.approvedImageId && <img src={bookImage(book.id, c.approvedImageId)} alt={`${c.name} בספר`} loading="lazy" />}
                </div>
                <figcaption>
                  <b>{c.name}</b> · {kindLabel(c.kind, c.pronouns === 'she')}
                </figcaption>
              </figure>
            ))}
          </section>
          <BookViewer book={book} view={view} onView={setView} />
          <section className="sample-end">
            <h2>רוצים ספר כזה, עם הילד שלכם?</h2>
            <p>מעלים תמונה, כותבים רעיון במשפט, ומקבלים טיוטה מאוירת לפני שמשלמים.</p>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => void create()} disabled={creating}>
              {creating ? 'פותחים ספר חדש…' : 'מתחילים ספר'}
            </button>
          </section>
        </>
      )}
      {!book && <p className="muted">טוענים את הספר…</p>}
    </main>
  )
}
