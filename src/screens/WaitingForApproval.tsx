import type { Me } from '../api/client'

/** Signed in with Google, but Tal hasn't let this account make books yet (every book costs real money to draw). */
export function WaitingForApproval({ me }: { me: Me }) {
  return (
    <main id="main" className="page">
      <h1 tabIndex={-1}>{me.name ? `${me.name.split(' ')[0]}, ` : ''}כמעט שם</h1>
      <p className="lede">
        האתר עדיין בהרצה, ובינתיים יצירת ספרים פתוחה לקבוצה קטנה. ראינו שנכנסתם עם <bdi dir="ltr">{me.email}</bdi>. כשנאשר את החשבון תוכלו להתחיל
        ספר, ונעדכן אתכם במייל.
      </p>
      <a className="btn btn-quiet" href="/#/">
        בינתיים, לספרים לדוגמה
      </a>
    </main>
  )
}
