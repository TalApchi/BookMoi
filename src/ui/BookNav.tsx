import { paths, type BookSection } from '../routing/router'

const STEPS: { section: BookSection; label: string }[] = [
  { section: 'setup', label: 'הסיפור' },
  { section: 'characters', label: 'הדמויות' },
  { section: 'overview', label: 'סקירה' },
]

export function BookNav({ projectId, current }: { projectId: string; current: BookSection }) {
  return (
    <nav className="book-nav" aria-label="שלבי הספר">
      <ol>
        {STEPS.map((step, i) => (
          <li key={step.section}>
            <a href={paths.book(projectId, step.section)} aria-current={step.section === current ? 'step' : undefined}>
              <span className="step-num" aria-hidden="true">
                {i + 1}
              </span>
              {step.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}
