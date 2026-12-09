import { paths } from '../routing/router'

export function AppHeader() {
  return (
    <header className="app-header">
      <a className="skip-link" href="#main">
        דילוג לתוכן
      </a>
      <a className="brand" href={paths.books()} aria-label="BookMoi, חזרה לספרים שלי">
        <span className="brand-mark" aria-hidden="true" />
        <span className="brand-name">BookMoi</span>
        <span className="brand-tag">סטודיו לספרי ילדים אישיים</span>
      </a>
      <nav aria-label="ראשי">
        <a href={paths.books()}>הספרים שלי</a>
      </nav>
    </header>
  )
}
