import type { Me } from '../api/client'
import { localPhone } from '../domain/phone'

/** Signed in by SMS, but Tal hasn't let this account make books yet (every book costs real money to draw). */
export function WaitingForApproval({ me }: { me: Me }) {
  return (
    <main id="main" className="page">
      <h1 tabIndex={-1}>כמעט שם</h1>
      <p className="lede">
        האתר עדיין בהרצה, ובינתיים יצירת ספרים פתוחה לקבוצה קטנה. נכנסתם עם המספר <bdi dir="ltr">{localPhone(me.account)}</bdi>. כשנאשר אותו תוכלו להתחיל ספר, ונעדכן אתכם.
      </p>
      <a className="btn btn-quiet" href="/#/">
        בינתיים, לספרים לדוגמה
      </a>
    </main>
  )
}
