import { useRef } from 'react'
import { AGE_HINTS, GENERATION_LABELS, IDEA_INSPIRATIONS, THEME_INSPIRATIONS } from '../domain/labels'
import { READER_AGES, type BookSettings, type GenerationPreference, type ReaderAge, type StoryBrief } from '../domain/types'
import type { ProjectEditor } from '../hooks/useProjectEditor'
import { paths } from '../routing/router'
import { ChoiceGroup } from '../ui/ChoiceGroup'

export function BookSetup({ editor }: { editor: ProjectEditor }) {
  const { project, update } = editor
  const { settings, brief } = project
  const ideaRef = useRef<HTMLTextAreaElement>(null)

  const setSettings = (patch: Partial<BookSettings>) => update((p) => ({ ...p, settings: { ...p.settings, ...patch } }))
  const setBrief = (patch: Partial<StoryBrief>) => update((p) => ({ ...p, brief: { ...p.brief, ...patch } }))

  function addInspiration(text: string) {
    const current = brief.idea.trim()
    setBrief({ idea: current ? `${current}\n${text}` : text })
    ideaRef.current?.focus()
  }

  return (
    <div className="step">
      <header className="step-head">
        <h1 tabIndex={-1}>על מה הספר?</h1>
        <p className="lede">משפט אחד מספיק. אם יש לכם עלילה שלמה בראש, כתבו את כולה.</p>
      </header>

      <form className="form" onSubmit={(e) => e.preventDefault()}>
        <section className="form-section" aria-labelledby="idea-h">
          <h2 id="idea-h" className="section-title">
            הסיפור
          </h2>

          <div className="field">
            <label htmlFor="idea">רעיון לסיפור</label>
            <p className="field-hint" id="idea-hint">
              למשל: "נועה והכלב שלה בוטן מחפשים את הירח שנעלם". אפשר גם רשימת אירועים או תיאור מפורט.
            </p>
            <textarea
              id="idea"
              ref={ideaRef}
              rows={6}
              value={brief.idea}
              aria-describedby="idea-hint idea-count"
              onChange={(e) => setBrief({ idea: e.target.value })}
            />
            <p className="field-count" id="idea-count">
              {brief.idea.trim().length} תווים
            </p>
          </div>

          <div className="inspiration" role="group" aria-labelledby="insp-label">
            <p id="insp-label" className="inspiration-label">
              צריכים השראה? לחיצה מוסיפה לרעיון:
            </p>
            <div className="chips">
              {IDEA_INSPIRATIONS.map((text) => (
                <button key={text} type="button" className="chip" onClick={() => addInspiration(text)}>
                  {text}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="theme">
              נושא או מסר <span className="optional">(לא חובה)</span>
            </label>
            <p className="field-hint" id="theme-hint">
              משהו שתרצו שהסיפור ילמד או ירגיש, בלי להטיף.
            </p>
            <input
              id="theme"
              type="text"
              value={brief.theme}
              aria-describedby="theme-hint"
              onChange={(e) => setBrief({ theme: e.target.value })}
            />
            <div className="chips chips-small" role="group" aria-label="נושאים לדוגמה">
              {THEME_INSPIRATIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="chip"
                  aria-pressed={brief.theme.trim() === t}
                  onClick={() => setBrief({ theme: brief.theme.trim() === t ? '' : t })}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="title">
              שם זמני לספר <span className="optional">(לא חובה)</span>
            </label>
            <input
              id="title"
              type="text"
              value={project.title}
              placeholder="אם תשאירו ריק, נקרא לו על שם הגיבור"
              onChange={(e) => update((p) => ({ ...p, title: e.target.value }))}
            />
          </div>
        </section>

        <section className="form-section" aria-labelledby="reader-h">
          <h2 id="reader-h" className="section-title">
            למי הספר
          </h2>

          <ChoiceGroup<'he' | 'en'>
            legend="שפת הספר"
            name="language"
            layout="row"
            value={settings.language}
            onChange={() => setSettings({ language: 'he' })}
            choices={[
              { value: 'he', title: 'עברית' },
              { value: 'en', title: 'English', hint: 'בקרוב', disabled: true },
            ]}
          />

          <ChoiceGroup<ReaderAge>
            legend="גיל הקורא"
            description="קובע את אורך המשפטים, אוצר המילים ומורכבות העלילה."
            name="age"
            layout="row"
            value={settings.readerAge}
            onChange={(readerAge) => setSettings({ readerAge })}
            choices={READER_AGES.map((age) => ({ value: age, title: `גיל ${age}` }))}
          />
          {settings.readerAge && <p className="age-hint">{AGE_HINTS[settings.readerAge]}</p>}

          <div className="field field-toggle">
            <input
              id="vocalized"
              type="checkbox"
              role="switch"
              checked={settings.vocalized}
              aria-describedby="vocal-hint"
              onChange={(e) => setSettings({ vocalized: e.target.checked })}
            />
            <div>
              <label htmlFor="vocalized">טקסט מנוקד</label>
              <p className="field-hint" id="vocal-hint">
                ניקוד מלא עוזר לקריאה בקול ולקוראים מתחילים. מומלץ להשאיר.
              </p>
            </div>
          </div>
        </section>

        <section className="form-section" aria-labelledby="next-h">
          <h2 id="next-h" className="section-title">
            כשנגיע ליצירה
          </h2>
          <ChoiceGroup<GenerationPreference>
            legend="איך תרצו להתחיל?"
            description="נשמור את הבחירה לשלב היצירה. אפשר לשנות אותה עד אז."
            name="generation"
            value={settings.generationPreference}
            onChange={(generationPreference) => setSettings({ generationPreference })}
            choices={(Object.keys(GENERATION_LABELS) as GenerationPreference[]).map((key) => ({
              value: key,
              ...GENERATION_LABELS[key],
            }))}
          />
        </section>

        <div className="form-footer">
          <a className="link-quiet" href={paths.book(project.id, 'characters')}>
            חזרה לדמויות
          </a>{' '}
          <a className="btn btn-primary" href={paths.book(project.id, 'overview')}>
            המשך לסקירה
          </a>
        </div>
      </form>
    </div>
  )
}
