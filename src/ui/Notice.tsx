import type { ReactNode } from 'react'
import { STORAGE_MESSAGES, type StorageError } from '../storage/errors'

interface NoticeProps {
  tone: 'error' | 'info' | 'warning'
  title: string
  children?: ReactNode
  action?: ReactNode
}

export function Notice({ tone, title, children, action }: NoticeProps) {
  return (
    <div className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <p className="notice-title">{title}</p>
      {children && <div className="notice-body">{children}</div>}
      {action && <div className="notice-action">{action}</div>}
    </div>
  )
}

export function StorageNotice({ error, action }: { error: StorageError; action?: ReactNode }) {
  const msg = STORAGE_MESSAGES[error.kind]
  return (
    <Notice tone="error" title={msg.title} action={action}>
      <p>{msg.detail}</p>
    </Notice>
  )
}
