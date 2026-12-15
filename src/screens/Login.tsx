import { useEffect, useRef, useState } from 'react'
import { api } from '../api/client'

interface AuthConfig {
  googleClientId: string
  email: boolean
  adminPassword: boolean
}

interface GoogleId {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }): void
  renderButton(el: HTMLElement, o: Record<string, unknown>): void
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } }
  }
}

const GSI = 'https://accounts.google.com/gsi/client'

function loadGoogle(): Promise<GoogleId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = GSI
    s.async = true
    s.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('no google')))
    s.onerror = () => reject(new Error('no google'))
    document.head.appendChild(s)
  })
}

/** Parents sign in with Google; each book is saved to their account. Tal also has a backup admin password. */
export function Login({ onDone }: { onDone: () => void }) {
  const [cfg, setCfg] = useState<AuthConfig | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const button = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api<AuthConfig>('auth/config').then(setCfg, (e) => setError((e as Error).message))
  }, [])

  useEffect(() => {
    if (!cfg?.googleClientId || !button.current) return
    const el = button.current
    loadGoogle().then(
      (g) => {
        g.initialize({
          client_id: cfg.googleClientId,
          callback: async ({ credential }) => {
            setBusy(true)
            setError(null)
            try {
              await api('auth/google', { json: { credential } })
              onDone()
            } catch (err) {
              setError((err as Error).message)
              setBusy(false)
            }
          },
        })
        g.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'he', width: 280 })
      },
      () => setError('לא הצלחנו לטעון את הכניסה של Google. בדקו את החיבור ונסו לרענן.'),
    )
  }, [cfg, onDone])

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
      await api('auth/email/start', { json: { email } })
      setCodeSent(true)
      setCode('')
    })
  }

  const checkCode = (e: React.FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await api('auth/email/verify', { json: { email, code } })
      onDone()
    })
  }

  async function adminLogin(e: React.FormEvent) {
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
      <div className="login-card">
        <h1 tabIndex={-1}>כניסה</h1>
        <p className="lede">
          נכנסים עם Google או עם קוד במייל, וכל הספרים שלכם נשמרים בחשבון: אפשר לחזור אליהם מכל מכשיר, ורק אתם רואים אותם.
        </p>
        {cfg && !cfg.googleClientId && !cfg.email && <p className="save-error">הכניסה עוד לא הוגדרה באתר.</p>}
        {cfg?.googleClientId && <div ref={button} className="google-button" aria-busy={busy} />}
        {cfg?.googleClientId && cfg.email && (
          <p className="login-or" aria-hidden="true">
            או
          </p>
        )}
        {cfg?.email &&
          (!codeSent ? (
            <form className="login-email" onSubmit={sendCode}>
              <div className="field">
                <label htmlFor="login-email">כניסה עם קוד במייל</label>
                <input id="login-email" type="email" autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
              </div>
              <button type="submit" className="btn btn-quiet" disabled={!email.trim() || busy}>
                {busy ? 'שולחים…' : 'שלחו לי קוד'}
              </button>
            </form>
          ) : (
            <form className="login-email" onSubmit={checkCode}>
              <div className="field">
                <label htmlFor="login-code">
                  שלחנו קוד בן 6 ספרות ל-<bdi dir="ltr">{email}</bdi>
                </label>
                <input
                  id="login-code"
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
                לא הגיע? לשלוח שוב או לתקן את הכתובת
              </button>
            </form>
          ))}
        {error && (
          <p className="save-error" role="alert">
            {error}
          </p>
        )}
        <p className="login-note">
          האתר עדיין בהרצה: אחרי הכניסה הראשונה נאשר את החשבון ונעדכן אתכם. רוצים להיות מהראשונים? <a href="/#/?to=feedback">השאירו מייל בדף הבית</a>.
        </p>
        {cfg?.adminPassword && (
          <details className="admin-login">
            <summary>כניסת מנהל</summary>
            <form onSubmit={(e) => void adminLogin(e)}>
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
