import { api, type Me } from '../api/client'
import { paths, type Route } from '../routing/router'

export function AppHeader({ route, me }: { route: Route; me: Me | null }) {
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
          <rect x="3" y="5" width="28" height="24" rx="6" fill="#C8A27A" stroke="#2E2A26" strokeWidth="3" />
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
              ספרים לדוגמה
            </a>
            <a href="#feedback" className="nav-quiet" onClick={(e) => scrollToId(e, 'feedback')}>
              משוב
            </a>
          </>
        )}
        <a href={paths.books()} aria-current={route.name === 'books' ? 'page' : undefined}>
          {me ? 'הספרים שלי' : 'כניסה למתנסים'}
        </a>
        {me?.role === 'admin' && (
          <a href={paths.admin()} aria-current={route.name === 'admin' ? 'page' : undefined}>
            ניהול
          </a>
        )}
        {me && (
          <button
            type="button"
            className="link-btn nav-quiet"
            onClick={async () => {
              await api('logout', { method: 'POST' }).catch(() => undefined)
              window.location.reload()
            }}
          >
            יציאה
          </button>
        )}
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
