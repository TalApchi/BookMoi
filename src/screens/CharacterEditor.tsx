import { useId, useState, type DragEvent } from 'react'
import { characterLabel, updateCharacter } from '../domain/project'
import { CLOTHING_LABELS, KIND_LABELS, PRONOUN_LABELS } from '../domain/labels'
import {
  MAX_PHOTOS_PER_CHARACTER,
  type Character,
  type CharacterKind,
  type ClothingPolicy,
  type Pronouns,
  type ReferenceImage,
} from '../domain/types'
import type { ProjectEditor } from '../hooks/useProjectEditor'
import { STORAGE_MESSAGES, StorageError, toStorageError } from '../storage/errors'
import {
  ACCEPTED_IMAGE_TYPES,
  LOW_RES_WARNING_PX,
  PHOTO_PROBLEM_MESSAGES,
  PhotoError,
  deletePhotos,
  storePhoto,
} from '../storage/repository'
import { ChoiceGroup } from '../ui/ChoiceGroup'
import { FeatureChips } from '../ui/FeatureChips'
import { paths } from '../routing/router'
import { Notice } from '../ui/Notice'
import { Photo } from '../ui/Photo'

interface Props {
  editor: ProjectEditor
  character: Character
  onRemove?: () => void
}

/** Turn any upload failure into one readable Hebrew line. */
function describeUploadError(error: unknown, fileName: string): string {
  if (error instanceof PhotoError) return `${fileName}: ${PHOTO_PROBLEM_MESSAGES[error.problem]}`
  const storage = error instanceof StorageError ? error : toStorageError(error)
  const msg = STORAGE_MESSAGES[storage.kind]
  return `${fileName}: ${msg.title}. ${msg.detail}`
}

export function CharacterEditor({ editor, character, onRemove }: Props) {
  const { project, update, saveNow } = editor
  const uid = useId()
  const isLead = character.role === 'protagonist'
  const label = characterLabel(character, project)
  const [busy, setBusy] = useState<string | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const [announcement, setAnnouncement] = useState('')
  const [dragging, setDragging] = useState(false)

  const change = (fn: (c: Character) => Character) => update((p) => updateCharacter(p, character.id, fn))
  const set = (patch: Partial<Character>) => change((c) => ({ ...c, ...patch }))

  async function addPhotos(files: File[]) {
    if (files.length === 0) return
    const room = MAX_PHOTOS_PER_CHARACTER - character.photos.length
    const issues: string[] = files.slice(room).map((f) => `${f.name}: ${PHOTO_PROBLEM_MESSAGES['too-many']}`)
    const accepted = files.slice(0, Math.max(room, 0))
    setBusy(accepted.length === 1 ? 'מעלים תמונה…' : `מעלים ${accepted.length} תמונות…`)
    let added = 0
    for (const file of accepted) {
      try {
        const meta = await storePhoto(project.id, file)
        change((c) => ({ ...c, photos: [...c.photos, meta] }))
        added++
      } catch (error) {
        issues.push(describeUploadError(error, file.name))
      }
    }
    if (added > 0) await saveNow()
    setProblems(issues)
    setBusy(null)
    setAnnouncement(added > 0 ? `נוספו ${added} תמונות של ${label}` : '')
  }

  async function replacePhoto(old: ReferenceImage, file: File) {
    setBusy('מחליפים תמונה…')
    try {
      const meta = await storePhoto(project.id, file)
      change((c) => ({ ...c, photos: c.photos.map((p) => (p.id === old.id ? meta : p)) }))
      if (await saveNow()) await deletePhotos([old.id]).catch(() => undefined)
      setProblems([])
      setAnnouncement(`התמונה של ${label} הוחלפה`)
    } catch (error) {
      setProblems([describeUploadError(error, file.name)])
    } finally {
      setBusy(null)
    }
  }

  async function removePhoto(photo: ReferenceImage, index: number) {
    change((c) => ({ ...c, photos: c.photos.filter((p) => p.id !== photo.id) }))
    setAnnouncement(`תמונה ${index + 1} של ${label} הוסרה`)
    document.getElementById(`${uid}-upload`)?.focus()
    if (await saveNow()) await deletePhotos([photo.id]).catch(() => undefined)
  }

  function makeLead(photo: ReferenceImage) {
    change((c) => ({ ...c, photos: [photo, ...c.photos.filter((p) => p.id !== photo.id)] }))
    setAnnouncement(`התמונה נקבעה כתמונה הראשית של ${label}`)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    void addPhotos(Array.from(e.dataTransfer.files))
  }

  const full = character.photos.length >= MAX_PHOTOS_PER_CHARACTER
  const TILTS = [-4, 3, -2, 4, -3, 2, -1, 3]

  return (
    <section className="char-panel" aria-labelledby="char-title">
      <div className="char-panel-body">
        {/* Photos first: they are what every illustration must match. */}
        <div
          className={`photo-panel ${dragging ? 'is-dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <p className="char-role">{isLead ? 'הדמות הראשית' : 'דמות משנה'}</p>
          <h2 id="char-title" tabIndex={-1} className="char-title">
            התמונות של {label}
          </h2>
          <p className="char-lede">
            תמונה אחת ברורה של הפנים, באור יום, מספיקה. אם יש, הוסיפו עוד תמונה של כל הגוף. התמונה הראשונה היא תמונת
            הפנים הראשית.
          </p>

          {character.photos.length > 0 && (
            <ul className="photo-row" aria-label={`התמונות של ${label}`}>
              {character.photos.map((photo, i) => {
                const lowRes = Math.min(photo.width, photo.height) < LOW_RES_WARNING_PX
                const replaceId = `${uid}-replace-${photo.id}`
                return (
                  <li key={photo.id} className="photo-item">
                    <span className="photo-circle" style={{ rotate: `${TILTS[i % TILTS.length]}deg` }}>
                      <Photo imageId={photo.id} alt={`${label}, תמונה ${i + 1}`} className="photo-thumb" />
                    </span>
                    {i === 0 && <span className="photo-badge">ראשית</span>}
                    {lowRes && (
                      <span className="photo-warn">
                        חדות נמוכה ({photo.width}×{photo.height})
                      </span>
                    )}
                    <div className="photo-actions">
                      <input
                        id={replaceId}
                        type="file"
                        className="sr-only"
                        accept={ACCEPTED_IMAGE_TYPES.join(',')}
                        disabled={busy !== null}
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          if (file) void replacePhoto(photo, file)
                        }}
                      />
                      <label htmlFor={replaceId} className="mini-btn">
                        החלפה<span className="sr-only"> של תמונה {i + 1}</span>
                      </label>
                      <button type="button" className="mini-btn" onClick={() => void removePhoto(photo, i)} disabled={busy !== null}>
                        הסרה<span className="sr-only"> של תמונה {i + 1}</span>
                      </button>
                    </div>
                    {i !== 0 && (
                      <button type="button" className="link-btn" onClick={() => makeLead(photo)}>
                        לתמונה הראשית<span className="sr-only"> (תמונה {i + 1})</span>
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          <div className="upload">
            <input
              id={`${uid}-upload`}
              type="file"
              className="sr-only"
              multiple
              accept={ACCEPTED_IMAGE_TYPES.join(',')}
              disabled={full || busy !== null}
              aria-describedby={`${uid}-upload-hint`}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? [])
                e.target.value = ''
                void addPhotos(files)
              }}
            />
            <label htmlFor={`${uid}-upload`} className={`dropzone ${full || busy ? 'is-disabled' : ''}`}>
              <span className="dropzone-title">
                {busy ?? (full ? 'הגעתם למקסימום התמונות' : character.photos.length ? '+ גררו לכאן עוד תמונות' : `+ גררו לכאן תמונות של ${label}`)}
              </span>
              {!busy && !full && <span className="dropzone-sub">או לחצו כדי לבחור מהטלפון או מהמחשב</span>}
            </label>
            <p className="field-hint" id={`${uid}-upload-hint`}>
              JPG, PNG או WEBP, עד 15MB. {character.photos.length} מתוך {MAX_PHOTOS_PER_CHARACTER} תמונות.
            </p>
          </div>
          <p className="sr-only" role="status" aria-live="polite">
            {announcement}
          </p>
          {problems.length > 0 && (
            <Notice tone="warning" title="חלק מהתמונות לא נוספו">
              <ul>
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </Notice>
          )}
        </div>

        <div className="char-fields">
          <div className="field">
            <label htmlFor={`${uid}-name`}>השם בספר</label>
            <input
              id={`${uid}-name`}
              type="text"
              autoComplete="off"
              value={character.name}
              placeholder={isLead ? 'למשל: נועה' : 'למשל: שוקו'}
              onChange={(e) => set({ name: e.target.value })}
            />
          </div>

          <ChoiceGroup<CharacterKind>
            legend="מי זה?"
            name={`${uid}-kind`}
            layout="row"
            value={character.kind}
            onChange={(kind) => set({ kind })}
            choices={(Object.keys(KIND_LABELS) as CharacterKind[]).map((k) => ({ value: k, title: KIND_LABELS[k] }))}
          />

          <ChoiceGroup<Pronouns>
            legend="לשון"
            description="כדי שהסיפור יכתוב 'הוא רץ' או 'היא רצה'."
            name={`${uid}-pron`}
            layout="row"
            value={character.pronouns}
            onChange={(pronouns) => set({ pronouns })}
            choices={(['she', 'he'] as Pronouns[]).map((k) => ({ value: k, title: PRONOUN_LABELS[k] }))}
          />

          <FeatureChips
            label="מה חייב להישמר בציור?"
            hint="מה שגורם לכם להגיד 'זה בדיוק הוא': משקפיים, נמשים, אוזן מקופלת. Enter מוסיף."
            value={character.identifyingFeatures}
            onChange={(identifyingFeatures) => set({ identifyingFeatures })}
          />

          <ChoiceGroup<ClothingPolicy>
            legend="בגדים"
            description={CLOTHING_LABELS[character.clothing].hint}
            name={`${uid}-clothing`}
            layout="row"
            value={character.clothing}
            onChange={(clothing) => set({ clothing })}
            choices={(Object.keys(CLOTHING_LABELS) as ClothingPolicy[]).map((k) => ({ value: k, title: CLOTHING_LABELS[k].title }))}
          />

          <div className="field">
            <label htmlFor={`${uid}-notes`}>
              הערות על המראה <span className="optional">(לא חובה)</span>
            </label>
            <p className="field-hint" id={`${uid}-notes-hint`}>
              מה שלא רואים טוב בתמונות: גובה, צבע עיניים, תסרוקת שהשתנתה.
            </p>
            <textarea
              id={`${uid}-notes`}
              rows={2}
              value={character.appearanceNotes}
              aria-describedby={`${uid}-notes-hint`}
              onChange={(e) => set({ appearanceNotes: e.target.value })}
            />
          </div>

          <p className="char-note">
            בשלב הבא נצייר את {label} ותאשרו את הדמות לפני שמתחילים את הספר. עד אז התמונות נשמרות רק בדפדפן שלכם.
          </p>
          {onRemove && (
            <button type="button" className="link-btn link-danger remove-char" onClick={onRemove}>
              הסרת {label} מהספר
            </button>
          )}
        </div>
      </div>
      <footer className="char-panel-foot">
        <a className="link-quiet" href={paths.book(project.id, 'setup')}>
          חזרה
        </a>
        <a className="btn btn-primary" href={paths.book(project.id, 'overview')}>
          שמירה והמשך לסקירה
        </a>
      </footer>
    </section>
  )
}
