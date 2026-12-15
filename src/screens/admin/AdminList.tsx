import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { ServerBook } from '../../shared/api'
import { paths } from '../../routing/router'
import { Notice } from '../../ui/Notice'
import { ORDER_STATUS_LABELS } from '../made/OrderStatusView'
import { STAGE_LABELS, judgeStats } from './adminShared'
import { FeedbackList } from './FeedbackList'
import { UsersPanel } from './UsersPanel'

/** Tal's desk: every book, orders first, with cost and checker numbers. */
export function AdminList() {
  const [books, setBooks] = useState<ServerBook[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [onlyOrders, setOnlyOrders] = useState(false)

  useEffect(() => {
    api<ServerBook[]>('admin/books').then(setBooks, (e) => setError((e as Error).message))
  }, [])

  const shown = (books ?? [])
    .filter((b) => !onlyOrders || b.order)
    .sort((a, b) => Number(!!b.order && b.order.status === 'awaiting-review') - Number(!!a.order && a.order.status === 'awaiting-review'))
  const waiting = (books ?? []).filter((b) => b.order?.status === 'awaiting-review').length
  const spend = (books ?? []).reduce((n, b) => n + b.costs.usd, 0)

  return (
    <main id="main" className="page">
      <div className="page-head">
        <div>
          <h1 tabIndex={-1}>ניהול: בדיקת הזמנות</h1>
          <p className="lede">
            {waiting ? `${waiting} הזמנות מחכות לבדיקה שלך.` : 'אין הזמנות שמחכות לבדיקה.'} סך עלות היצירה עד היום: ${spend.toFixed(2)}
          </p>
        </div>
        <a className="btn btn-quiet" href="api/admin/review-log.csv" download>
          הורדת יומן בדיקות (CSV)
        </a>
      </div>
      {error && (
        <Notice tone="error" title="לא נטען">
          <p>{error}</p>
        </Notice>
      )}
      <label className="admin-filter">
        <input type="checkbox" checked={onlyOrders} onChange={(e) => setOnlyOrders(e.target.checked)} /> רק ספרים שהוזמנו
      </label>
      {books && shown.length === 0 && <p className="muted">עוד אין כאן כלום.</p>}
      {shown.length > 0 && (
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">ספר</th>
              <th scope="col">שלב</th>
              <th scope="col">הזמנה</th>
              <th scope="col">בודק אוטומטי</th>
              <th scope="col">עלות</th>
              <th scope="col">נוצר</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((b) => {
              const j = judgeStats(b)
              return (
                <tr key={b.id} className={b.order?.status === 'awaiting-review' ? 'is-waiting' : ''}>
                  <td>
                    <a href={paths.adminBook(b.id)}>{b.title || `הספר של ${b.characters[0]?.name ?? '?'}`}</a>
                    <div className="field-hint">{b.characters.map((c) => c.name).join(' · ')}</div>
                  </td>
                  <td>{STAGE_LABELS[b.stage]}</td>
                  <td>{b.order ? `${b.order.number} · ${ORDER_STATUS_LABELS[b.order.status]}` : '-'}</td>
                  <td>{j.pages ? `${j.firstTry}/${j.pages} עברו בניסיון ראשון` : '-'}</td>
                  <td dir="ltr">${b.costs.usd.toFixed(2)}</td>
                  <td>{new Date(b.createdAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <UsersPanel />
      <FeedbackList />
    </main>
  )
}
