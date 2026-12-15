import { useEffect, useState } from 'react'
import { api } from '../../api/client'

interface User {
  email: string
  name: string
  approved: boolean
  firstSeenAt: string
  lastSeenAt: string
}

/** Who signed in with Google, and who may make books. Tal can also approve an email before the person signs in. */
export function UsersPanel() {
  const [users, setUsers] = useState<User[] | null>(null)
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<User[]>('admin/users').then(setUsers, (e) => setError((e as Error).message))
  }, [])

  async function set(target: string, approved: boolean) {
    setError(null)
    try {
      setUsers(await api<User[]>('admin/users', { json: { email: target, approved } }))
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }

  const waiting = (users ?? []).filter((u) => !u.approved && u.firstSeenAt).length
  return (
    <section className="admin-feedback" aria-labelledby="users-title">
      <h2 id="users-title">
        הורים שנכנסו ({users?.length ?? 0}){waiting ? ` · ${waiting} מחכים לאישור` : ''}
      </h2>
      <p className="muted">רק מי שמאושר יכול להתחיל ספר. כל ספר עולה כסף אמיתי באיור.</p>
      <form
        className="admin-filter"
        onSubmit={async (e) => {
          e.preventDefault()
          if (await set(email, true)) setEmail('')
        }}
      >
        <label htmlFor="approve-email">לאשר מראש מייל:</label>
        <input id="approve-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" />
        <button type="submit" className="btn btn-quiet" disabled={!email.trim()}>
          אישור
        </button>
      </form>
      {error && (
        <p className="save-error" role="alert">
          {error}
        </p>
      )}
      {users && users.length > 0 && (
        <ul className="admin-feedback-list">
          {users.map((u) => (
            <li key={u.email}>
              <p>
                <b>{u.name || 'בלי שם'}</b> · <bdi dir="ltr">{u.email}</bdi>
                <span className="muted">
                  {' '}
                  · {u.lastSeenAt ? `נכנס לאחרונה ${new Date(u.lastSeenAt).toLocaleDateString('he-IL')}` : 'עוד לא נכנס'}
                </span>
              </p>
              <button type="button" className={`btn ${u.approved ? 'btn-quiet' : 'btn-primary'}`} onClick={() => void set(u.email, !u.approved)}>
                {u.approved ? 'ביטול אישור' : 'אישור ליצירת ספרים'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
