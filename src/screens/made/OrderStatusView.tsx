import type { OrderStatus, ServerBook } from '../../shared/api'
import { paths } from '../../routing/router'
import { BookImage } from './common'

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  'paid-editing': 'שולם, מחכה לאישור הסופי שלכם',
  'awaiting-review': 'בבדיקה אנושית',
  'approved-for-print': 'אושר להדפסה',
  printing: 'בהדפסה',
  shipped: 'נשלח',
  'returned-to-customer': 'הוחזר אליכם לתיקון',
}

const TIMELINE: OrderStatus[] = ['paid-editing', 'awaiting-review', 'approved-for-print', 'printing', 'shipped']

/** After ordering: confirmation, where the order stands, and what happens next. */
export function OrderStatusView({ book }: { book: ServerBook }) {
  const order = book.order
  if (!order) return null
  const current = TIMELINE.indexOf(order.status)
  return (
    <div className="step">
      <header className="step-head">
        <p className="hand-note hand-note-ok">ההזמנה התקבלה!</p>
        <h1 tabIndex={-1}>הזמנה {order.number}</h1>
        <p className="lede">
          תודה, {order.shipping.fullName.split(' ')[0]}. לפני שהספר עולה לדפוס, אנחנו עוברים על כל עמוד בעין אנושית. אם משהו לא מושלם,
          נחזיר אליכם עם הסבר.
        </p>
      </header>
      <div className="status-layout">
        <ol className="timeline" aria-label="מצב ההזמנה">
          {order.status === 'paid-editing' ? (
            <li className="is-current">
              <strong>{ORDER_STATUS_LABELS[order.status]}</strong>
              <p>מציירים את כל העמודים. עברו על הספר, תקנו מה שצריך, ושלחו להדפסה כשהכל מושלם.</p>
              <a className="btn btn-primary btn-sm" href={paths.made(book.id, 'book')}>
                לספר
              </a>
            </li>
          ) : order.status === 'returned-to-customer' ? (
            <li className="is-current">
              <strong>{ORDER_STATUS_LABELS[order.status]}</strong>
              {order.adminNote && <p>{order.adminNote}</p>}
              <a className="btn btn-primary btn-sm" href={paths.made(book.id, 'book')}>
                לתיקון הספר
              </a>
            </li>
          ) : (
            TIMELINE.map((s, i) => (
              <li key={s} className={i < current ? 'is-done' : i === current ? 'is-current' : ''} aria-current={i === current ? 'step' : undefined}>
                <strong>{ORDER_STATUS_LABELS[s]}</strong>
                {i === current && order.adminNote && <p>{order.adminNote}</p>}
              </li>
            ))
          )}
        </ol>
        <aside className="order-summary">
          {book.cover?.illustration.imageId && <BookImage book={book} imageId={book.cover.illustration.imageId} alt="הכריכה" />}
          <p className="summary-title">{book.titleVocalized || book.title}</p>
          <p className="field-hint">
            {order.copies} {order.copies === 1 ? 'עותק' : 'עותקים'} · {order.total} ₪ (דמו, ללא חיוב)
          </p>
          <p className="field-hint">
            נשלח אל: {order.shipping.street}, {order.shipping.city}
          </p>
          <a className="link-quiet" href={paths.made(book.id, 'book')}>
            לצפייה בספר
          </a>
        </aside>
      </div>
    </div>
  )
}
