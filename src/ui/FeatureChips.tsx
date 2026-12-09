import { useId, useState } from 'react'

const TINTS = ['chip-tint-a', 'chip-tint-b', 'chip-tint-c']

interface Props {
  label: string
  hint: string
  value: string[]
  onChange: (value: string[]) => void
}

/** "What must be preserved": each feature is a removable chip. */
export function FeatureChips({ label, hint, value, onChange }: Props) {
  const [draft, setDraft] = useState('')
  const id = useId()

  function add() {
    const items = draft
      .split(/[,،\n]+/)
      .map((s) => s.trim())
      .filter((s) => s && !value.includes(s))
    if (items.length) onChange([...value, ...items])
    setDraft('')
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <p className="field-hint" id={`${id}-hint`}>
        {hint}
      </p>
      {value.length > 0 && (
        <ul className="feature-chips" aria-label={label}>
          {value.map((f, i) => (
            <li key={f} className={`feature-chip ${TINTS[i % TINTS.length]}`}>
              <span>{f}</span>
              <button type="button" aria-label={`הסרת "${f}"`} onClick={() => onChange(value.filter((x) => x !== f))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="feature-add">
        <input
          id={id}
          type="text"
          value={draft}
          aria-describedby={`${id}-hint`}
          placeholder="למשל: נמשים על האף"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
        />
        <button type="button" className="btn btn-secondary btn-sm" onClick={add} disabled={!draft.trim()}>
          + הוספה
        </button>
      </div>
    </div>
  )
}
