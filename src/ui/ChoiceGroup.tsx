import { useId } from 'react'

export interface Choice<T extends string | number> {
  value: T
  title: string
  hint?: string
  disabled?: boolean
}

interface ChoiceGroupProps<T extends string | number> {
  legend: string
  description?: string
  name: string
  value: T | null
  choices: Choice<T>[]
  onChange: (value: T) => void
  layout?: 'row' | 'stack'
}

/** Native radio buttons styled as choices: arrow keys and screen readers work for free. */
export function ChoiceGroup<T extends string | number>({
  legend,
  description,
  name,
  value,
  choices,
  onChange,
  layout = 'stack',
}: ChoiceGroupProps<T>) {
  const descId = useId()
  return (
    <fieldset className={`choice-group choice-${layout}`} aria-describedby={description ? descId : undefined}>
      <legend>{legend}</legend>
      {description && (
        <p className="field-hint" id={descId}>
          {description}
        </p>
      )}
      <div className="choices">
        {choices.map((choice) => (
          <label key={String(choice.value)} className={`choice ${choice.disabled ? 'is-disabled' : ''}`}>
            <input
              type="radio"
              name={name}
              value={String(choice.value)}
              checked={value === choice.value}
              disabled={choice.disabled}
              onChange={() => onChange(choice.value)}
            />
            <span className="choice-text">
              <span className="choice-title">{choice.title}</span>
              {choice.hint && <span className="choice-hint">{choice.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
