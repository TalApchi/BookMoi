import { paths, type Route } from '../routing/router'

export function AppHeader({ route }: { route: Route }) {
  const onHome = route.name === 'home'
  return (
    <header className="app-header">
      <a className="skip-link" href="#main" onClick={(e) => {
        // Hash links are routes here, so move focus by hand.
        e.preventDefault()
        document.querySelector<HTMLElement>('main h1')?.focus()
      }}>
        דילוג לתוכן
      </a>
      <a className="brand" href={paths.home()} aria-label="BookMoi, לדף הבית" dir="ltr">
        <svg width="30" height="30" viewBox="0 0 34 34" aria-hidden="true">
          <rect x="3" y="5" width="28" height="24" rx="6" fill="#5B3B2A" stroke="#2E2A26" strokeWidth="3" />
          <path d="M17 5v24" stroke="#2E2A26" strokeWidth="3" />
        </svg>
        BookMoi
      </a>
      <nav aria-label="ראשי" className="main-nav">
        {onHome && (
          <>
            <a href="#how" className="nav-quiet" onClick={(e) => scrollToId(e, 'how')}>
              איך זה עובד
            </a>
            <a href="#sample" className="nav-quiet" onClick={(e) => scrollToId(e, 'sample')}>
              ספר לדוגמה
            </a>
          </>
        )}
        <a href={paths.books()} aria-current={route.name === 'books' ? 'page' : undefined}>
          הספרים שלי
        </a>
      </nav>
    </header>
  )
}

/** In-page anchors on the homepage (the hash itself is used for routing). */
export function scrollToId(e: React.MouseEvent, id: string) {
  e.preventDefault()
  const el = document.getElementById(id)
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  el?.focus({ preventScroll: true })
}
