import { useId, useRef, useState, type DragEvent } from 'react'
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
  const uploadInput = useRef<HTMLInputElement>(null)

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
    uploadInput.current?.focus()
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
  const titleId = `char-${character.id}-title`

  return (
    <section className={`character ${isLead ? 'character-lead' : ''}`} aria-labelledby={titleId}>
      <header className="character-head">
        <p className="character-role">{isLead ? 'הדמות הראשית' : 'דמות משנה'}</p>
        <h2 id={titleId} tabIndex={-1} className="character-name">
          {label}
        </h2>
        {onRemove && (
          <button type="button" className="btn btn-quiet btn-danger-text" onClick={onRemove}>
            הסרת הדמות
          </button>
        )}
      </header>

      <div className="character-body">
        {/* Photos come first: they are what the illustrations must match. */}
        <div
          className={`photo-panel ${dragging ? 'is-dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <h3 className="sub-title">תמונות לדוגמה</h3>
          {character.photos.length === 0 ? (
            <div className="photo-empty-panel">
              <Photo imageId={null} alt="" className="photo-hero" placeholder="אין עדיין תמונות" />
            </div>
          ) : (
            <ul className="photo-grid" aria-label={`התמונות של ${label}`}>
              {character.photos.map((photo, i) => {
                const lowRes = Math.min(photo.width, photo.height) < LOW_RES_WARNING_PX
                const replaceId = `${uid}-replace-${photo.id}`
                return (
                  <li key={photo.id} className={`photo-item ${i === 0 ? 'is-lead' : ''}`}>
                    <Photo imageId={photo.id} alt={`${label}, תמונה ${i + 1}`} className="photo-thumb" />
                    {i === 0 && <span className="photo-badge">ראשית</span>}
                    {lowRes && (
                      <span className="photo-warn">
                        רזולוציה נמוכה ({photo.width}×{photo.height}). עדיף תמונה חדה יותר.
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
                      <label htmlFor={replaceId} className="link-btn">
                        החלפה<span className="sr-only"> של תמונה {i + 1}</span>
                      </label>
                      {i !== 0 && (
                        <button type="button" className="link-btn" onClick={() => makeLead(photo)}>
                          לראשית<span className="sr-only"> (תמונה {i + 1})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="link-btn link-danger"
                        onClick={() => void removePhoto(photo, i)}
                        disabled={busy !== null}
                      >
                        הסרה<span className="sr-only"> של תמונה {i + 1}</span>
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          <div className="upload">
            <input
              ref={uploadInput}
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
            <label htmlFor={`${uid}-upload`} className={`btn btn-secondary upload-btn ${full || busy ? 'is-disabled' : ''}`}>
              {busy ?? (character.photos.length ? 'הוספת תמונות' : `העלאת תמונות של ${label}`)}
            </label>
            <p className="field-hint" id={`${uid}-upload-hint`}>
              {full
                ? `הגעתם למקסימום של ${MAX_PHOTOS_PER_CHARACTER} תמונות.`
                : `JPG, PNG או WEBP, עד 15MB. אפשר גם לגרור לכאן. ${character.photos.length}/${MAX_PHOTOS_PER_CHARACTER}`}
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

        <div className="character-fields">
          <div className="field">
            <label htmlFor={`${uid}-name`}>שם הדמות</label>
            <input
              id={`${uid}-name`}
              type="text"
              autoComplete="off"
              value={character.name}
              placeholder={isLead ? 'למשל: נועה' : 'למשל: בוטן'}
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
            legend="איך לפנות בסיפור?"
            description="בעברית הסיפור צריך לדעת אם לכתוב 'הוא רץ' או 'היא רצה'."
            name={`${uid}-pron`}
            layout="row"
            value={character.pronouns}
            onChange={(pronouns) => set({ pronouns })}
            choices={(Object.keys(PRONOUN_LABELS) as Pronouns[]).map((k) => ({ value: k, title: PRONOUN_LABELS[k] }))}
          />

          <div className="field">
            <label htmlFor={`${uid}-features`}>סימנים מזהים שחייבים להישמר</label>
            <p className="field-hint" id={`${uid}-features-hint`}>
              מה שגורם לכם להגיד "זה בדיוק הוא". למשל: משקפיים אדומים, נמש על הלחי, אוזן אחת מקופלת.
            </p>
            <textarea
              id={`${uid}-features`}
              rows={3}
              value={character.identifyingFeatures}
              aria-describedby={`${uid}-features-hint`}
              onChange={(e) => set({ identifyingFeatures: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor={`${uid}-notes`}>
              הערות על המראה <span className="optional">(לא חובה)</span>
            </label>
            <p className="field-hint" id={`${uid}-notes-hint`}>
              מה שלא רואים טוב בתמונות: גובה, צבע עיניים, תסרוקת שהשתנתה.
            </p>
            <textarea
              id={`${uid}-notes`}
              rows={3}
              value={character.appearanceNotes}
              aria-describedby={`${uid}-notes-hint`}
              onChange={(e) => set({ appearanceNotes: e.target.value })}
            />
          </div>

          <ChoiceGroup<ClothingPolicy>
            legend="בגדים באיורים"
            name={`${uid}-clothing`}
            value={character.clothing}
            onChange={(clothing) => set({ clothing })}
            choices={(Object.keys(CLOTHING_LABELS) as ClothingPolicy[]).map((k) => ({ value: k, ...CLOTHING_LABELS[k] }))}
          />
        </div>
      </div>
    </section>
  )
}
