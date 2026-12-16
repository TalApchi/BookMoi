import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import { localPhone } from '../../domain/phone'

interface User {
  phone: string
  approved: boolean
  firstSeenAt: string
  lastSeenAt: string
}

/** Who signed in, and who may make books. Tal can also approve a number before the person signs in. */
export function UsersPanel() {
  const [users, setUsers] = useState<User[] | null>(null)
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<User[]>('admin/users').then(setUsers, (e) => setError((e as Error).message))
  }, [])

  async function set(target: string, approved: boolean) {
    setError(null)
    try {
      setUsers(await api<User[]>('admin/users', { json: { phone: target, approved } }))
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
          if (await set(phone, true)) setPhone('')
        }}
      >
        <label htmlFor="approve-phone">לאשר מראש מספר:</label>
        <input id="approve-phone" type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="050-1234567" />
        <button type="submit" className="btn btn-quiet" disabled={!phone.trim()}>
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
            <li key={u.phone}>
              <p>
                <b>
                  <bdi dir="ltr">{localPhone(u.phone)}</bdi>
                </b>
                <span className="muted">
                  {' '}
                  · {u.lastSeenAt ? `נכנס לאחרונה ${new Date(u.lastSeenAt).toLocaleDateString('he-IL')}` : 'עוד לא נכנס'}
                </span>
              </p>
              <button type="button" className={`btn ${u.approved ? 'btn-quiet' : 'btn-primary'}`} onClick={() => void set(u.phone, !u.approved)}>
                {u.approved ? 'ביטול אישור' : 'אישור ליצירת ספרים'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
