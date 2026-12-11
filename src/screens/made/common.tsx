import { useState } from 'react'
import { bookImage, post } from '../../api/client'
import type { Job, ServerBook } from '../../shared/api'
import { Notice } from '../../ui/Notice'

export type Accept = (book: ServerBook) => void

export function BookImage({
  book,
  imageId,
  alt,
  className = '',
  original = false,
}: {
  book: ServerBook
  imageId: string
  alt: string
  className?: string
  original?: boolean
}) {
  return <img className={`made-img ${className}`} src={bookImage(book.id, imageId, original)} alt={alt} loading="lazy" />
}

/** Progress of the server's current job, with a retry button when it failed. */
export function JobBar({ book, accept, hint }: { book: ServerBook; accept: Accept; hint?: string }) {
  const job: Job | null = book.job
  const [retrying, setRetrying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!job) return null
  if (job.status === 'failed') {
    return (
      <Notice
        tone="error"
        title={job.error ?? 'משהו השתבש'}
        action={
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={retrying}
            onClick={async () => {
              setRetrying(true)
              setError(null)
              try {
                accept(await post(`books/${book.id}/retry`))
              } catch (e) {
                setError((e as Error).message)
              } finally {
                setRetrying(false)
              }
            }}
          >
            לנסות שוב
          </button>
        }
      >
        {error && <p>{error}</p>}
      </Notice>
    )
  }
  if (job.status !== 'running') return null
  const pct = job.total ? Math.round((job.done / job.total) * 100) : 0
  return (
    <div className="job-bar" role="status" aria-live="polite">
      <p className="job-msg">
        <span className="job-spinner" aria-hidden="true" />
        {job.message}
        {/* "3 of 5" on the story job reads like "the book has 5 pages": the bar alone says enough there. */}
        {job.total > 1 && job.kind !== 'story' && (
          <span className="muted">
            {' '}
            · {job.done} מתוך {job.total}
          </span>
        )}
      </p>
      {job.total > 1 && (
        <div className="job-track" aria-hidden="true">
          <span style={{ inlineSize: `${Math.max(4, pct)}%` }} />
        </div>
      )}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  )
}

/** Runs a server action, shows "working" and any error next to the button. */
export function useAction(accept: Accept) {
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  async function run(key: string, path: string, body: unknown = {}) {
    setPending(key)
    setError(null)
    try {
      const b = await post(path, body)
      accept(b)
      return b
    } catch (e) {
      setError((e as Error).message)
      return null
    } finally {
      setPending(null)
    }
  }
  return { run, pending, error, setError }
}
