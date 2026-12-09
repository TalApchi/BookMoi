import { stepComplete } from '../domain/project'
import type { BookProject } from '../domain/types'
import { paths, type BookSection } from '../routing/router'

const STEPS: { section: BookSection; label: string }[] = [
  { section: 'setup', label: 'פרטי הספר' },
  { section: 'characters', label: 'הדמויות' },
  { section: 'overview', label: 'סקירה' },
]

/** The wizard progress bar: done steps get a check, the current one is highlighted. */
export function BookNav({ project, current }: { project: BookProject; current: BookSection }) {
  return (
    <nav className="book-nav" aria-label="שלבי הספר">
      <ol>
        {STEPS.map((step, i) => {
          const isCurrent = step.section === current
          const done = !isCurrent && step.section !== 'overview' && stepComplete(project, step.section)
          return (
            <li key={step.section} className={isCurrent ? 'is-current' : done ? 'is-done' : ''}>
              <a href={paths.book(project.id, step.section)} aria-current={isCurrent ? 'step' : undefined}>
                <span className="step-dot" aria-hidden="true">
                  {done ? '✓' : i + 1}
                </span>
                {step.label}
                {done && <span className="sr-only"> (הושלם)</span>}
              </a>
            </li>
          )
        })}
        {project.serverBookId ? (
          <li>
            <a href={paths.made(project.serverBookId, 'characters')}>
              <span className="step-dot" aria-hidden="true">
                4
              </span>
              יצירה
            </a>
          </li>
        ) : (
          <li className="is-later">
            <span className="step-later">
              <span className="step-dot" aria-hidden="true">
                4
              </span>
              יצירה
            </span>
          </li>
        )}
      </ol>
    </nav>
  )
}
