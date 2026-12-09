import { characterLabel, protagonistOf, readiness, supportingOf } from '../domain/project'
import { AGE_HINTS, CLOTHING_LABELS, GENERATION_LABELS, KIND_LABELS, PRONOUN_LABELS } from '../domain/labels'
import type { Character } from '../domain/types'
import type { ProjectEditor } from '../hooks/useProjectEditor'
import { navigate, paths } from '../routing/router'
import { useState } from 'react'
import { createFromDraft } from '../api/createFromDraft'
import { Notice } from '../ui/Notice'
import { Photo } from '../ui/Photo'

function Missing() {
  return <span className="missing">עוד לא מולא</span>
}

function CharacterSummary({ character, editor }: { character: Character; editor: ProjectEditor }) {
  const { project } = editor
  const label = characterLabel(character, project)
  const [lead, ...rest] = character.photos
  return (
    <article className={`summary-character ${character.role === 'protagonist' ? 'is-lead' : ''}`} aria-label={label}>
      <div className="summary-photos">
        <div className="pasted pasted-summary">
          <span className="tape" aria-hidden="true" />
          <Photo imageId={lead?.id} alt={lead ? `${label}, תמונה ראשית` : ''} className="summary-photo-lead" placeholder="אין תמונה" />
        </div>
        {rest.length > 0 && (
          <div className="summary-photo-strip">
            {rest.map((p, i) => (
              <Photo key={p.id} imageId={p.id} alt={`${label}, תמונה ${i + 2}`} className="summary-photo-small" />
            ))}
          </div>
        )}
      </div>
      <div className="summary-character-text">
        <p className="character-role">{character.role === 'protagonist' ? 'הדמות הראשית' : 'דמות משנה'}</p>
        <h3>{label}</h3>
        <dl className="facts">
          <div>
            <dt>מי זה</dt>
            <dd>{character.kind ? KIND_LABELS[character.kind] : <Missing />}</dd>
          </div>
          <div>
            <dt>פנייה</dt>
            <dd>{character.pronouns ? PRONOUN_LABELS[character.pronouns] : <Missing />}</dd>
          </div>
          <div>
            <dt>תמונות</dt>
            <dd>{character.photos.length}</dd>
          </div>
          <div>
            <dt>בגדים</dt>
            <dd>{CLOTHING_LABELS[character.clothing].title}</dd>
          </div>
          <div className="fact-wide">
            <dt>סימנים מזהים</dt>
            <dd>
              {character.identifyingFeatures.length ? (
                <ul className="feature-chips">
                  {character.identifyingFeatures.map((f, i) => (
                    <li key={f} className={`feature-chip chip-tint-${'abc'[i % 3]}`}>
                      {f}
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="muted">לא צוינו</span>
              )}
            </dd>
          </div>
          {character.appearanceNotes.trim() && (
            <div className="fact-wide">
              <dt>הערות מראה</dt>
              <dd>{character.appearanceNotes.trim()}</dd>
            </div>
          )}
        </dl>
        <a className="edit-link" href={paths.book(project.id, 'characters', character.id)}>
          עריכת {label}
        </a>
      </div>
    </article>
  )
}

export function Overview({ editor }: { editor: ProjectEditor }) {
  const { project } = editor
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  async function send() {
    setSending(true)
    setSendError(null)
    try {
      const book = await createFromDraft(project)
      editor.update((p) => ({ ...p, serverBookId: book.id }))
      await editor.saveNow()
      navigate(paths.made(book.id, 'characters'))
    } catch (e) {
      setSendError((e as Error).message)
      setSending(false)
    }
  }
  const { settings, brief } = project
  const items = readiness(project)
  const required = items.filter((i) => !i.soft)
  const missing = required.filter((i) => !i.done)

  return (
    <div className="step">
      <header className="step-head">
        <h1 tabIndex={-1}>סקירת הספר</h1>
        <p className="lede">כל מה ששמרתם עד עכשיו, במקום אחד. אפשר לערוך כל חלק.</p>
      </header>

      <section className="summary-section" aria-labelledby="sum-story">
        <div className="summary-head">
          <h2 id="sum-story">הסיפור</h2>
          <a className="edit-link" href={paths.book(project.id, 'setup')}>
            עריכת הסיפור
          </a>
        </div>
        <blockquote className="brief-quote">{brief.idea.trim() || <Missing />}</blockquote>
        <dl className="facts">
          <div>
            <dt>נושא או מסר</dt>
            <dd>{brief.theme.trim() || <span className="muted">ללא</span>}</dd>
          </div>
          <div>
            <dt>שפה</dt>
            <dd>עברית</dd>
          </div>
          <div>
            <dt>גיל הקורא</dt>
            <dd>
              {settings.readerAge ? (
                <>
                  גיל {settings.readerAge} <span className="muted">· {AGE_HINTS[settings.readerAge]}</span>
                </>
              ) : (
                <Missing />
              )}
            </dd>
          </div>
          <div>
            <dt>ניקוד</dt>
            <dd>{settings.vocalized ? 'טקסט מנוקד' : 'בלי ניקוד'}</dd>
          </div>
          <div className="fact-wide">
            <dt>כשנגיע ליצירה</dt>
            <dd>{GENERATION_LABELS[settings.generationPreference].title}</dd>
          </div>
        </dl>
      </section>

      <section className="summary-section" aria-labelledby="sum-chars">
        <div className="summary-head">
          <h2 id="sum-chars">הדמויות</h2>
          <a className="edit-link" href={paths.book(project.id, 'characters')}>
            עריכת הדמויות
          </a>
        </div>
        <div className="summary-characters">
          <CharacterSummary character={protagonistOf(project)} editor={editor} />
          {supportingOf(project).map((c) => (
            <CharacterSummary key={c.id} character={c} editor={editor} />
          ))}
        </div>
      </section>

      <section className="summary-section next-milestone" aria-labelledby="sum-next">
        <h2 id="sum-next">יצירת הספר</h2>
        {project.serverBookId ? (
          <>
            <p>הספר כבר נוצר מהטיוטה הזו. ממשיכים משם: אישור הדמויות, הסיפור והאיורים.</p>
            <a className="btn btn-primary" href={paths.made(project.serverBookId, 'characters')}>
              המשך לספר
            </a>
          </>
        ) : (
          <>
            <p>כשלוחצים, התמונות והטקסט עוברים לשרת שלנו ושם קורים הקסמים, לפי הסדר:</p>
            <ol className="next-steps">
              <li>מציירים 4 אפשרויות לכל דמות, ואתם בוחרים את הדומה ביותר. בלי אישור שלכם לא מאיירים אף עמוד.</li>
              <li>
                {settings.generationPreference === 'suggestions' ? 'כמה כיווני סיפור לבחירה, ואז ' : ''}טיוטה מלאה, מנוקדת ומותאמת
                לגיל {settings.readerAge ?? ''}.
              </li>
              <li>כל העמודים מאוירים. אפשר לערוך טקסט, לבקש ציור מחדש, ורק אז להזמין.</li>
            </ol>

            <div className="readiness" aria-labelledby="ready-h">
              <h3 id="ready-h">
                {missing.length === 0 ? 'הטיוטה מוכנה ליצירה' : `חסרים עוד ${missing.length} פרטים לפני היצירה`}
              </h3>
              <ul>
                {items.map((item) => (
                  <li key={item.id} className={item.done ? 'is-done' : item.soft ? 'is-soft' : 'is-missing'}>
                    <span className="sr-only">{item.done ? 'הושלם: ' : item.soft ? 'המלצה: ' : 'חסר: '}</span>
                    {item.done ? item.label : <a href={paths.book(project.id, item.section)}>{item.label}</a>}
                  </li>
                ))}
              </ul>
            </div>

            {sendError && (
              <Notice tone="error" title="לא הצלחנו להתחיל">
                <p>{sendError}</p>
              </Notice>
            )}
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={missing.length > 0 || sending}
              aria-describedby="gen-why"
              onClick={() => void send()}
            >
              {sending ? 'שולחים את התמונות…' : 'יצירת הספר'}
            </button>
            <p className="field-hint" id="gen-why">
              {missing.length > 0
                ? 'הכפתור ייפתח כשכל הפרטים יושלמו.'
                : 'אחרי הלחיצה הטיוטה ננעלת, כדי שהספר והטיוטה לא יתפצלו. התשלום רק בסוף, ובגרסת הדמו אין חיוב בכלל.'}
            </p>
          </>
        )}
      </section>
    </div>
  )
}
