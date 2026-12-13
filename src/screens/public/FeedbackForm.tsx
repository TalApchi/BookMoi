import { useState } from 'react'
import { api } from '../../api/client'

/** Anyone who found the site can tell Tal what they think, or ask to try it. Saved on the server, read in the admin screen. */
export function FeedbackForm() {
  const [message, setMessage] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [wantsAccess, setWantsAccess] = useState(false)
  const [website, setWebsite] = useState('') // hidden trap for bots
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setState('sending')
    setError(null)
    try {
      await api('feedback', { json: { message, name, email, wantsAccess, website, page: window.location.hash || '#/' } })
      setState('sent')
    } catch (err) {
      setError((err as Error).message)
      setState('idle')
    }
  }

  if (state === 'sent') {
    return (
      <div className="feedback-done" role="status">
        <h3>תודה! קיבלנו.</h3>
        <p>{wantsAccess ? 'נשלח לכם מייל כשיתפנה מקום לנסות.' : 'כל הודעה נקראת, באמת.'}</p>
      </div>
    )
  }

  return (
    <form className="feedback-form" onSubmit={(e) => void submit(e)}>
      <div className="field">
        <label htmlFor="fb-msg">מה חשבתם? מה חסר? מה הייתם משנים?</label>
        <textarea id="fb-msg" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={3000} />
      </div>
      <div className="feedback-row">
        <div className="field">
          <label htmlFor="fb-name">שם (לא חובה)</label>
          <input id="fb-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="fb-email">מייל {wantsAccess ? '' : '(לא חובה)'}</label>
          <input
            id="fb-email"
            type="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={120}
            autoComplete="email"
            required={wantsAccess}
          />
        </div>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={wantsAccess} onChange={(e) => setWantsAccess(e.target.checked)} />
        אני רוצה לנסות ליצור ספר עם הילד שלי כשייפתח מקום
      </label>
      <p className="field-hint">המייל ישמש רק כדי לחזור אליכם. לא נעביר אותו לאף אחד.</p>
      <input className="hp-field" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
      {error && (
        <p className="save-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={state === 'sending' || (!message.trim() && !wantsAccess)}>
        {state === 'sending' ? 'שולחים…' : 'שליחה'}
      </button>
    </form>
  )
}
