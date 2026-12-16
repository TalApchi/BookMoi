import { useEffect, useState } from 'react'
import { api } from '../api/client'

interface AuthConfig {
  sms: boolean
  adminPassword: boolean
}

/** Parents sign in with a code by SMS; each book is saved to their number. Tal also has a backup admin password. */
export function Login({ onDone }: { onDone: () => void }) {
  const [cfg, setCfg] = useState<AuthConfig | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [password, setPassword] = useState('')

  useEffect(() => {
    api<AuthConfig>('auth/config').then(setCfg, (e) => setError((e as Error).message))
  }, [])

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const sendCode = (e: React.FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await api('auth/sms/start', { json: { phone } })
      setCodeSent(true)
      setCode('')
    })
  }

  const checkCode = (e: React.FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await api('auth/sms/verify', { json: { phone, code } })
      onDone()
    })
  }

  const adminLogin = (e: React.FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await api('login', { json: { password } })
      onDone()
    })
  }

  return (
    <main id="main" className="page login-page">
      <div className="login-card">
        <h1 tabIndex={-1}>כניסה</h1>
        <p className="lede">שולחים לכם קוד בהודעה לנייד, ובלי סיסמה. הספרים שלכם נשמרים למספר, ורק אתם רואים אותם.</p>
        {cfg && !cfg.sms && <p className="save-error">הכניסה עם SMS עוד לא הוגדרה באתר.</p>}
        {cfg?.sms &&
          (!codeSent ? (
            <form className="login-step" onSubmit={sendCode}>
              <div className="field">
                <label htmlFor="login-phone">מספר נייד</label>
                <input
                  id="login-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="050-1234567"
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={phone.replace(/\D/g, '').length < 9 || busy}>
                {busy ? 'שולחים…' : 'שלחו לי קוד'}
              </button>
            </form>
          ) : (
            <form className="login-step" onSubmit={checkCode}>
              <div className="field">
                <label htmlFor="login-code">
                  שלחנו קוד בן 6 ספרות למספר <bdi dir="ltr" className="nowrap">{phone}</bdi>
                </label>
                <input
                  id="login-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  dir="ltr"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  autoFocus
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={code.length !== 6 || busy}>
                {busy ? 'נכנסים…' : 'כניסה'}
              </button>
              <button type="button" className="link-btn" onClick={() => setCodeSent(false)}>
                לא הגיע? לשלוח שוב או לתקן את המספר
              </button>
            </form>
          ))}
        {error && (
          <p className="save-error" role="alert">
            {error}
          </p>
        )}
        <p className="login-note">
          האתר עדיין בהרצה: אחרי הכניסה הראשונה נאשר את המספר ונעדכן אתכם. רוצים להיות מהראשונים? <a href="/#/?to=feedback">השאירו פרטים בדף הבית</a>.
        </p>
        {cfg?.adminPassword && (
          <details className="admin-login">
            <summary>כניסת מנהל</summary>
            <form onSubmit={adminLogin}>
              <div className="field">
                <label htmlFor="pw">סיסמת מנהל</label>
                <input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
              </div>
              <button type="submit" className="btn btn-quiet" disabled={!password || busy}>
                כניסה
              </button>
            </form>
          </details>
        )}
      </div>
    </main>
  )
}
