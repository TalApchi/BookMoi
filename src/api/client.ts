/**
 * The website's only door to the server. Every call goes through here,
 * so login and error messages are handled the same way everywhere.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ServerBook } from '../shared/api'

export interface Me {
  role: 'customer' | 'admin'
  /** The mobile number (+972...); empty for the admin password and for local development. */
  account: string
  /** Tal approved this person to make books. */
  canCreate: boolean
  /** New books per 24 hours; null = no limit (admins). */
  booksPerDay: number | null
  /** Free tastes left: books they may still start before ordering one. null = no limit (admins). */
  previewsLeft: number | null
  /** Their book that is not ordered yet, if any. */
  unpaidBookId: string | null
  mode: 'real' | 'mock'
  textProvider: string
  bookPages: number
  persistentStorage: boolean
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Fired when the server says the login expired; App shows the login screen. */
export const LOGIN_EVENT = 'bookmoi:login-required'

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init
  let res: Response
  try {
    res = await fetch(`api/${path}`, {
      credentials: 'same-origin',
      ...rest,
      ...(json !== undefined
        ? { method: rest.method ?? 'POST', body: JSON.stringify(json), headers: { 'Content-Type': 'application/json' } }
        : {}),
    })
  } catch {
    throw new ApiError(0, 'אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.')
  }
  if (res.status === 401 && path !== 'login') window.dispatchEvent(new Event(LOGIN_EVENT))
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok) throw new ApiError(res.status, body?.error ?? 'משהו השתבש. נסו שוב.')
  return body as T
}

export const post = <T = ServerBook>(path: string, json: unknown = {}) => api<T>(path, { json })

/** `original`: the admin screens ask for the unmarked image (the customer screens show what a parent sees, even to Tal). */
export const bookImage = (bookId: string, imageId: string, original = false) =>
  bookId.startsWith(SAMPLE_PREFIX)
    ? `${import.meta.env.BASE_URL}samples/books/${bookId.slice(SAMPLE_PREFIX.length)}/${imageId}`
    : `api/books/${bookId}/images/${imageId}${original ? '?original=1' : ''}`

/** Homepage sample books are static files in public/samples/books/<slug>, not books on the server. */
export const SAMPLE_PREFIX = 'sample-'

const busy = (b: ServerBook) =>
  b.job?.status === 'running' ||
  b.characters.some((c) => c.status === 'generating') ||
  [b.cover, ...b.pages].some((p) => p?.illustration.status === 'generating')

/**
 * Loads a server book and keeps it fresh: polls every 2 seconds while the
 * server is working on it, and stops when it is idle.
 */
export function useServerBook(id: string, path = `books/${id}`) {
  const [book, setBook] = useState<ServerBook | null>(null)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    window.clearTimeout(timer.current)
    try {
      const b = await api<ServerBook>(path)
      setBook(b)
      setError(null)
      if (busy(b)) timer.current = window.setTimeout(() => void load(), 2000)
    } catch (e) {
      setError((e as Error).message)
      timer.current = window.setTimeout(() => void load(), 5000)
    }
  }, [path])

  useEffect(() => {
    void load()
    return () => window.clearTimeout(timer.current)
  }, [load])

  /** Use after an action: show the server's answer at once and resume polling if needed. */
  const accept = useCallback(
    (b: ServerBook) => {
      setBook(b)
      window.clearTimeout(timer.current)
      if (busy(b)) timer.current = window.setTimeout(() => void load(), 1500)
    },
    [load],
  )

  return { book, error, reload: load, accept }
}

export function isBusy(b: ServerBook) {
  return busy(b)
}
