import { useState } from 'react'
import { api } from '../api/client'

/** The demo is private: one password for the site (Tal's admin password also opens the review screens). */
export function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('login', { json: { password } })
      onDone()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }
  return (
    <main id="main" className="page login-page">
      <form className="login-card" onSubmit={(e) => void submit(e)}>
        <h1 tabIndex={-1}>כניסה למתנסים</h1>
        <p className="lede">
          יצירת ספרים פתוחה בינתיים רק לקבוצה קטנה. אין לכם סיסמה? <a href="#/">השאירו מייל בדף הבית</a> ונזמין אתכם.
        </p>
        <div className="field">
          <label htmlFor="pw">סיסמה</label>
          <input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
        </div>
        {error && (
          <p className="save-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={!password || busy}>
          {busy ? 'נכנסים…' : 'כניסה'}
        </button>
      </form>
    </main>
  )
}
