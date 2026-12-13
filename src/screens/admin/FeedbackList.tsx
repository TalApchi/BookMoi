import { useEffect, useState } from 'react'
import { api } from '../../api/client'

interface Feedback {
  at: string
  message: string
  name: string
  email: string
  wantsAccess: boolean
  page: string
}

/** What visitors wrote in the homepage form, newest first. */
export function FeedbackList() {
  const [rows, setRows] = useState<Feedback[] | null>(null)
  useEffect(() => {
    api<Feedback[]>('admin/feedback').then(setRows, () => setRows([]))
  }, [])
  if (!rows) return null
  const want = rows.filter((r) => r.wantsAccess).length
  return (
    <section className="admin-feedback" aria-labelledby="fb-title">
      <h2 id="fb-title">
        משוב מהאתר ({rows.length}){want ? ` · ${want} רוצים לנסות` : ''}
      </h2>
      {rows.length === 0 ? (
        <p className="muted">עוד לא כתבו. כשהאתר יופיע בגוגל ויתחילו להגיע אנשים, ההודעות יופיעו כאן.</p>
      ) : (
        <ul className="admin-feedback-list">
          {rows.map((r) => (
            <li key={r.at + r.email}>
              <p className="muted">
                {new Date(r.at).toLocaleString('he-IL')} · {r.name || 'בלי שם'}
                {r.email && (
                  <>
                    {' '}
                    · <a href={`mailto:${r.email}`} dir="ltr">{r.email}</a>
                  </>
                )}
                {r.wantsAccess && <b> · רוצה לנסות</b>}
              </p>
              {r.message && <p>{r.message}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
