/**
 * Every storage failure becomes a StorageError with a `kind`, so the UI can
 * show one clear Hebrew message instead of a browser error code.
 */
export type StorageErrorKind =
  | 'unavailable' // IndexedDB missing or blocked (some private modes, strict settings)
  | 'quota' // device storage is full
  | 'blocked' // another open tab holds an old version of the database
  | 'not-found'
  | 'unknown'

export class StorageError extends Error {
  readonly kind: StorageErrorKind
  constructor(kind: StorageErrorKind, cause?: unknown) {
    super(`storage:${kind}`, { cause })
    this.name = 'StorageError'
    this.kind = kind
  }
}

export function toStorageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error
  const name = (error as { name?: string } | null)?.name
  switch (name) {
    case 'QuotaExceededError':
      return new StorageError('quota', error)
    case 'InvalidStateError':
    case 'SecurityError':
    case 'UnknownError':
      return new StorageError('unavailable', error)
    case 'NotFoundError':
      return new StorageError('not-found', error)
    default:
      return new StorageError('unknown', error)
  }
}

export const STORAGE_MESSAGES: Record<StorageErrorKind, { title: string; detail: string }> = {
  unavailable: {
    title: 'הדפדפן לא מאפשר לשמור טיוטות',
    detail: 'ייתכן שאתם בגלישה פרטית או שהשמירה חסומה בהגדרות. נסו בחלון רגיל או בדפדפן אחר.',
  },
  quota: {
    title: 'נגמר המקום לשמירה במכשיר',
    detail: 'התמונות האחרונות לא נשמרו. מחקו טיוטות ישנות או תמונות גדולות ונסו שוב.',
  },
  blocked: {
    title: 'האתר פתוח בלשונית אחרת עם גרסה ישנה',
    detail: 'סגרו את הלשוניות האחרות של האתר ורעננו את הדף.',
  },
  'not-found': {
    title: 'לא מצאנו את הטיוטה',
    detail: 'ייתכן שהיא נמחקה. חזרו לרשימת הספרים.',
  },
  unknown: {
    title: 'משהו השתבש בשמירה',
    detail: 'השינויים האחרונים אולי לא נשמרו. נסו שוב בעוד רגע.',
  },
}
