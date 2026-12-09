import type { SaveState } from '../hooks/useProjectEditor'

const TEXT: Record<SaveState, string> = {
  idle: 'הטיוטה שמורה במכשיר',
  pending: 'שומרים…',
  saving: 'שומרים…',
  saved: 'נשמר',
  error: 'השמירה נכשלה',
}

export function SaveStatus({ state }: { state: SaveState }) {
  return (
    <p className={`save-status save-${state}`} role="status" aria-live="polite">
      <span className="save-dot" aria-hidden="true" />
      {TEXT[state]}
    </p>
  )
}
