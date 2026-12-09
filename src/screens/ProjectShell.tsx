import { displayTitle } from '../domain/project'
import { useProjectEditor } from '../hooks/useProjectEditor'
import { paths, type BookSection } from '../routing/router'
import { BookNav } from '../ui/BookNav'
import { StorageNotice } from '../ui/Notice'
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
      <BookNav projectId={project.id} current={section} />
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
      {section === 'setup' && <BookSetup editor={editor} />}
      {section === 'characters' && <Characters editor={editor} focus={focus} />}
      {section === 'overview' && <Overview editor={editor} />}
    </main>
  )
}
