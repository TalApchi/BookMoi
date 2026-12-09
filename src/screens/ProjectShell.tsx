import { displayTitle } from '../domain/project'
import { useProjectEditor } from '../hooks/useProjectEditor'
import { paths, type BookSection } from '../routing/router'
import { BookNav } from '../ui/BookNav'
import { Notice, StorageNotice } from '../ui/Notice'
import { SaveStatus } from '../ui/SaveStatus'
import { BookSetup } from './BookSetup'
import { Characters } from './Characters'
import { Overview } from './Overview'

/** Loads a project once and hands the editor to whichever step is open. */
export function ProjectShell({ id, section, focus }: { id: string; section: BookSection; focus: string | null }) {
  const { load, editor } = useProjectEditor(id)

  if (load.status === 'loading') {
    return (
      <main id="main" className="page">
        <p className="muted">פותחים את הטיוטה…</p>
      </main>
    )
  }
  if (load.status === 'error' || !editor) {
    return (
      <main id="main" className="page">
        <h1 tabIndex={-1}>לא הצלחנו לפתוח את הספר</h1>
        {load.status === 'error' && (
          <StorageNotice
            error={load.error}
            action={
              <a className="btn btn-quiet" href={paths.books()}>
                חזרה לספרים שלי
              </a>
            }
          />
        )}
      </main>
    )
  }

  const { project, saveState, saveError } = editor
  return (
    <main id="main" className="page page-book">
      <div className="book-bar">
        <p className="book-bar-title">
          <a href={paths.books()} className="back-link">
            הספרים שלי
          </a>
          <span aria-hidden="true"> / </span>
          <span>{displayTitle(project)}</span>
        </p>
        <SaveStatus state={saveState} />
      </div>
      <BookNav project={project} current={section} />
      {saveError && (
        <StorageNotice
          error={saveError}
          action={
            <button type="button" className="btn btn-quiet" onClick={() => void editor.saveNow()}>
              לנסות לשמור שוב
            </button>
          }
        />
      )}
      {project.serverBookId && section !== 'overview' && (
        <Notice
          tone="info"
          title="הטיוטה נעולה כי הספר כבר נוצר ממנה"
          action={
            <>
              <a className="btn btn-primary btn-sm" href={paths.made(project.serverBookId, 'characters')}>
                המשך לספר
              </a>{' '}
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => editor.update((p) => ({ ...p, serverBookId: null }))}
              >
                לפתוח לעריכה וליצור גרסה חדשה
              </button>
            </>
          }
        >
          <p>אפשר לפתוח אותה שוב ולשלוח גרסה חדשה. הספר שכבר נוצר יישאר כמו שהוא.</p>
        </Notice>
      )}
      <fieldset className="lock-fieldset" disabled={!!project.serverBookId && section !== 'overview'}>
        {section === 'setup' && <BookSetup editor={editor} />}
        {section === 'characters' && <Characters editor={editor} focus={focus} />}
      </fieldset>
      {section === 'overview' && <Overview editor={editor} />}
    </main>
  )
}
