import { useCallback, useEffect, useState } from 'react'
import { displayTitle, protagonistOf } from '../domain/project'
import type { BookProject } from '../domain/types'
import { formatDate } from '../domain/labels'
import { paths } from '../routing/router'
import { useCreateBook } from '../hooks/useCreateBook'
import { deleteProject, listProjects } from '../storage/repository'
import { toStorageError, type StorageError } from '../storage/errors'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { api, bookImage } from '../api/client'
import type { BookStage, BookSummary } from '../shared/api'

const MADE_STAGE: Record<BookStage, string> = {
  characters: 'מחכה לאישור דמויות',
  story: 'בחירת סיפור',
  writing: 'בכתיבה',
  illustrating: 'באיור',
  review: 'מוכן לעריכה',
  ordered: 'הוזמן',
}
import { StorageNotice } from '../ui/Notice'
import { Photo } from '../ui/Photo'

type State = { status: 'loading' } | { status: 'ready'; projects: BookProject[] } | { status: 'error'; error: StorageError }

export function MyBooks() {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [actionError, setActionError] = useState<StorageError | null>(null)
  const [toDelete, setToDelete] = useState<BookProject | null>(null)
  const [deleting, setDeleting] = useState(false)
  const { create, creating, error: createError } = useCreateBook()
  const [announcement, setAnnouncement] = useState('')

  const refresh = useCallback(async () => {
    try {
      setState({ status: 'ready', projects: await listProjects() })
    } catch (error) {
      setState({ status: 'error', error: toStorageError(error) })
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const [made, setMade] = useState<BookSummary[]>([])
  useEffect(() => {
    api<BookSummary[]>('books').then(setMade, () => setMade([]))
  }, [])


  async function handleDelete() {
    if (!toDelete) return
    setDeleting(true)
    try {
      await deleteProject(toDelete.id)
      setAnnouncement(`הטיוטה "${displayTitle(toDelete)}" נמחקה`)
      setToDelete(null)
      await refresh()
      document.querySelector<HTMLElement>('main h1')?.focus()
    } catch (error) {
      setActionError(toStorageError(error))
      setToDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  const createButton = (
    <button type="button" className="btn btn-primary" onClick={() => void create()} disabled={creating}>
      {creating ? 'פותחים ספר חדש…' : 'ספר חדש'}
    </button>
  )

  return (
    <main id="main" className="page page-books">
      <div className="page-head">
        <div>
          <h1 tabIndex={-1}>הספרים שלי</h1>
          <p className="lede">כל ספר מתחיל כטיוטה. אפשר לחזור אליה בכל רגע, היא נשמרת במכשיר הזה.</p>
        </div>
        {state.status === 'ready' && state.projects.length > 0 && createButton}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {(actionError ?? createError) && <StorageNotice error={(actionError ?? createError)!} />}

      {made.length > 0 && (
        <section aria-labelledby="made-h" className="made-section">
          <h2 id="made-h" className="section-title">
            ספרים שנוצרו
          </h2>
          <ul className="book-list" aria-label="ספרים שנוצרו">
            {made.map((b) => {
              const title = b.titleVocalized || b.title || `הספר של ${b.names[0] ?? ''}`
              const section = b.stage === 'characters' ? 'characters' : b.stage === 'review' ? 'book' : b.stage === 'ordered' ? 'status' : 'story'
              return (
                <li key={b.id} className="book-row">
                  {b.coverImageId ? (
                    <img className="photo book-row-photo" src={bookImage(b.id, b.coverImageId)} alt="" />
                  ) : (
                    <span className="photo photo-empty book-row-photo" />
                  )}
                  <div className="book-row-main">
                    <h3 className="book-row-title">
                      <a href={paths.made(b.id, section)}>{title}</a>
                    </h3>
                    <p className="book-row-meta">
                      <span className="tag">{b.order ? `הזמנה ${b.order.number}` : MADE_STAGE[b.stage]}</span>
                      <span>{b.names.join(' · ')}</span>
                      <span>נוצר {formatDate(b.createdAt)}</span>
                    </p>
                  </div>
                  <div className="book-row-actions">
                    <a className="btn btn-quiet" href={paths.made(b.id, section)} aria-label={`פתיחת ${b.title || title}`}>
                      פתיחה
                    </a>
                  </div>
                </li>
              )
            })}
          </ul>
          <h2 className="section-title">טיוטות</h2>
        </section>
      )}

      {state.status === 'loading' && <p className="muted">טוענים את הטיוטות…</p>}
      {state.status === 'error' && (
        <StorageNotice
          error={state.error}
          action={
            <button type="button" className="btn btn-quiet" onClick={() => void refresh()}>
              לנסות שוב
            </button>
          }
        />
      )}

      {state.status === 'ready' && state.projects.length === 0 && (
        <section className="empty-state" aria-labelledby="empty-title">
          <div className="empty-art" aria-hidden="true">
            <span className="empty-book" />
            <span className="empty-photo empty-photo-a" />
            <span className="empty-photo empty-photo-b" />
          </div>
          <div className="empty-copy">
            <h2 id="empty-title">עוד אין כאן ספרים. ככה מתחילים:</h2>
            <ol className="empty-steps">
              <li>
                <strong>מספרים</strong> במשפט אחד או בעמוד שלם על מה הסיפור.
              </li>
              <li>
                <strong>מעלים תמונות</strong> של הגיבור או הגיבורה, ועד שתי דמויות נוספות. גם כלב מתקבל בברכה.
              </li>
              <li>
                <strong>בודקים ומאשרים</strong> לפני שמשהו נכתב, מאויר או מודפס.
              </li>
            </ol>
            {createButton}
          </div>
        </section>
      )}

      {state.status === 'ready' && state.projects.length > 0 && (
        <ul className="book-list" aria-label="טיוטות">
          {state.projects.map((project) => {
            const hero = protagonistOf(project)
            const title = displayTitle(project)
            const photoCount = project.characters.reduce((n, c) => n + c.photos.length, 0)
            return (
              <li key={project.id} className="book-row">
                <Photo imageId={hero.photos[0]?.id} alt="" className="book-row-photo" placeholder="?" />
                <div className="book-row-main">
                  <h2 className="book-row-title">
                    <a href={paths.book(project.id, 'overview')}>{title}</a>
                  </h2>
                  <p className="book-row-meta">
                    <span className="tag">{project.serverBookId ? 'טיוטה (נשלחה)' : 'טיוטה'}</span>
                    <span>
                      {project.characters.filter((c) => c.name.trim()).map((c) => c.name.trim()).join(' · ') || 'עוד בלי דמויות'}
                    </span>
                    <span>{photoCount} תמונות</span>
                    <span>עודכן {formatDate(project.updatedAt)}</span>
                  </p>
                  {project.brief.idea.trim() && <p className="book-row-idea">{project.brief.idea.trim()}</p>}
                </div>
                <div className="book-row-actions">
                  <a className="btn btn-quiet" href={paths.book(project.id, 'overview')} aria-label={`פתיחת ${title}`}>
                    פתיחה
                  </a>
                  <button
                    type="button"
                    className="btn btn-quiet btn-danger-text"
                    onClick={() => setToDelete(project)}
                    aria-label={`מחיקת ${title}`}
                  >
                    מחיקה
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="למחוק את הטיוטה?"
        confirmLabel="כן, למחוק לצמיתות"
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setToDelete(null)}
      >
        <p>
          הטיוטה <strong>{toDelete ? displayTitle(toDelete) : ''}</strong> וכל התמונות שהועלו אליה יימחקו מהמכשיר. אי אפשר לבטל את
          זה.
        </p>
      </ConfirmDialog>
    </main>
  )
}
