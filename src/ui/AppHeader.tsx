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
      <a className="brand" href={`/${paths.home()}`} aria-label="בדמותי, לדף הבית">
        <img className="brand-logo" src="/logo.svg" alt="" width="72" height="50" />
      </a>
      <nav aria-label="ראשי" className="main-nav">
        <a href={onHome ? '#how' : '/#/?to=how'} className="nav-quiet" onClick={(e) => onHome && scrollToId(e, 'how')}>
          איך זה עובד
        </a>
        <a href={onHome ? '#sample' : '/#/?to=sample'} className="nav-quiet" onClick={(e) => onHome && scrollToId(e, 'sample')}>
          ספרים לדוגמה
        </a>
        <a href="/questions" className="nav-quiet" aria-current={route.name === 'questions' ? 'page' : undefined}>
          שאלות נפוצות
        </a>
        <a href={`/${paths.books()}`} aria-current={route.name === 'books' ? 'page' : undefined}>
          {me ? 'הספרים שלי' : 'כניסה'}
        </a>
        {me?.role === 'admin' && (
          <a href={`/${paths.admin()}`} aria-current={route.name === 'admin' ? 'page' : undefined}>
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
