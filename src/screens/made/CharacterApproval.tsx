import { useState } from 'react'
import { PORTRAIT_ROUNDS, type ServerBook, type ServerCharacter } from '../../shared/api'
import { paths } from '../../routing/router'
import { Notice } from '../../ui/Notice'
import { BookImage, JobBar, useAction, type Accept } from './common'

const KIND_WORD: Record<string, string> = { child: 'הילד', adult: 'המבוגר', pet: 'החיה', fictional: 'הדמות' }

/** Step 1 after "create": four portrait options per character, the parent approves one each. */
export function CharacterApproval({ book, accept }: { book: ServerBook; accept: Accept }) {
  const allApproved = book.characters.every((c) => c.status === 'approved')
  const locked = book.stage !== 'characters' && book.stage !== 'story'
  return (
    <div className="step">
      <header className="step-head">
        <h1 tabIndex={-1}>מי מהם {book.characters.length > 1 ? 'הם באמת שלכם' : 'באמת שלכם'}?</h1>
        <p className="lede">
          ציירנו 4 אפשרויות לכל דמות. בחרו את הדומה ביותר. הציור שתבחרו ילווה את הדמות בכל עמוד בספר, אז שווה להתעכב כאן רגע.
        </p>
      </header>
      {locked && (
        <Notice tone="info" title="הדמויות כבר אושרו והספר נכתב">
          <p>כדי להחליף דמות צריך להתחיל ספר חדש מהטיוטה.</p>
        </Notice>
      )}
      <JobBar book={book} accept={accept} hint="ציור של 4 אפשרויות לוקח בדרך כלל פחות מדקה. אפשר להישאר כאן או לחזור אחר כך." />
      <div className="approve-list">
        {book.characters.map((c) => (
          <CharacterCard key={c.id} book={book} character={c} accept={accept} locked={locked} />
        ))}
      </div>
      <div className="form-footer">
        {allApproved ? (
          <a className="btn btn-primary btn-lg" href={paths.made(book.id, 'story')}>
            כל הדמויות אושרו. ממשיכים לסיפור
          </a>
        ) : (
          <p className="field-hint">אחרי שתאשרו את כל הדמויות נמשיך לסיפור.</p>
        )}
      </div>
    </div>
  )
}

function CharacterCard({ book, character: c, accept, locked }: { book: ServerBook; character: ServerCharacter; accept: Accept; locked: boolean }) {
  const { run, pending, error } = useAction(accept)
  const [redo, setRedo] = useState(false)
  const [feedback, setFeedback] = useState('')
  const busy = c.status === 'generating' || book.job?.status === 'running'

  return (
    <section className={`approve-card ${c.status === 'approved' ? 'is-approved' : ''}`} aria-labelledby={`ch-${c.id}`}>
      <div className="approve-head">
        <div className="approve-photo">
          <BookImage book={book} imageId={c.photoIds[0]} alt={`התמונה של ${c.name}`} />
          <span className="sample-label">התמונה שלכם</span>
        </div>
        <div>
          <p className="character-role">{c.role === 'protagonist' ? 'הדמות הראשית' : 'דמות משנה'}</p>
          <h2 id={`ch-${c.id}`}>{c.name}</h2>
          {c.status === 'approved' && <p className="hand-note hand-note-ok">אושר ✓</p>}
          {c.rounds > 1 && <p className="field-hint">סבב {c.rounds}</p>}
        </div>
      </div>

      {c.status === 'generating' && (
        <ul className="candidates" aria-label={`מציירים את ${c.name}`}>
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="candidate is-loading" aria-hidden="true" />
          ))}
        </ul>
      )}

      {c.status === 'failed' && (
        <Notice
          tone="error"
          title={c.error ?? 'הציור לא הצליח'}
          action={
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || !!pending} onClick={() => void run('redo', `books/${book.id}/characters/${c.id}/redo`, { feedback: c.feedback })}>
              לנסות שוב
            </button>
          }
        />
      )}

      {(c.status === 'ready' || c.status === 'approved') && (
        <>
          <fieldset className="candidates-group" disabled={locked || busy || !!pending}>
            <legend className="sr-only">בחרו את הציור הדומה ביותר ל{c.name}</legend>
            <ul className="candidates">
              {c.candidates.map((cand, i) => {
                const chosen = c.approvedImageId === cand.imageId
                return (
                  <li key={cand.imageId}>
                    <label className={`candidate ${chosen ? 'is-chosen' : ''}`}>
                      <input
                        type="radio"
                        name={`cand-${c.id}`}
                        checked={chosen}
                        onChange={() => void run(`pick-${i}`, `books/${book.id}/characters/${c.id}/approve`, { imageId: cand.imageId })}
                      />
                      <BookImage book={book} imageId={cand.imageId} alt={`אפשרות ${i + 1} ל${c.name}`} />
                      <span className="candidate-label">{chosen ? 'זה/זו! ✓' : `אפשרות ${i + 1}`}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </fieldset>
          {!locked && c.rounds >= PORTRAIT_ROUNDS && (
            <p className="field-hint">
              זה הסבב האחרון ({PORTRAIT_ROUNDS} מתוך {PORTRAIT_ROUNDS}). בחרו את האפשרות הכי דומה, ובשלב הבא אפשר לבקש תיקונים בעמודים.
            </p>
          )}
          {!locked && c.rounds < PORTRAIT_ROUNDS && (
            <div className="redo">
              {!redo ? (
                <button type="button" className="link-btn" onClick={() => setRedo(true)} disabled={busy}>
                  אף אחת לא מספיק דומה? ציירו לי 4 חדשות
                </button>
              ) : (
                <div className="field redo-form">
                  <label htmlFor={`fb-${c.id}`}>
                    מה לא מדויק? <span className="optional">(לא חובה, אבל עוזר מאוד)</span>
                  </label>
                  <textarea
                    id={`fb-${c.id}`}
                    rows={2}
                    value={feedback}
                    placeholder={`למשל: ${KIND_WORD[c.kind ?? 'child'] ?? 'הדמות'} נראה מבוגר מדי, השיער מתולתל יותר, הלחיים עגולות יותר`}
                    onChange={(e) => setFeedback(e.target.value)}
                  />
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy || !!pending}
                      onClick={async () => {
                        if (await run('redo', `books/${book.id}/characters/${c.id}/redo`, { feedback })) setRedo(false)
                      }}
                    >
                      {pending === 'redo' ? 'שולחים…' : 'ציירו 4 חדשות'}
                    </button>
                    <button type="button" className="btn btn-quiet btn-sm" onClick={() => setRedo(false)}>
                      ביטול
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
      {error && (
        <Notice tone="error" title="זה לא עבד">
          <p>{error}</p>
        </Notice>
      )}
    </section>
  )
}
