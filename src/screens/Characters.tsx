import { useEffect, useState } from 'react'
import { characterLabel, createCharacter, supportingOf, protagonistOf } from '../domain/project'
import { MAX_SUPPORTING_CHARACTERS } from '../domain/types'
import type { ProjectEditor } from '../hooks/useProjectEditor'
import { paths } from '../routing/router'
import { deletePhotos } from '../storage/repository'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { CharacterEditor } from './CharacterEditor'

export function Characters({ editor, focus }: { editor: ProjectEditor; focus: string | null }) {
  const { project, update, saveNow } = editor
  const protagonist = protagonistOf(project)
  const supporting = supportingOf(project)
  const [removeId, setRemoveId] = useState<string | null>(null)
  const toRemove = project.characters.find((c) => c.id === removeId) ?? null

  // Arriving from the overview's "edit" link: jump to that character.
  useEffect(() => {
    if (!focus) return
    const el = document.getElementById(`char-${focus}-title`)
    if (el) {
      el.scrollIntoView({ block: 'start' })
      el.focus({ preventScroll: true })
    }
  }, [focus])

  function addSupporting() {
    const character = createCharacter('supporting')
    update((p) => ({ ...p, characters: [...p.characters, character] }))
    void saveNow()
    // Let React render the new section, then move focus to it.
    requestAnimationFrame(() => document.getElementById(`char-${character.id}-title`)?.focus())
  }

  async function confirmRemove() {
    if (!toRemove) return
    const photoIds = toRemove.photos.map((p) => p.id)
    update((p) => ({ ...p, characters: p.characters.filter((c) => c.id !== toRemove.id) }))
    setRemoveId(null)
    if (await saveNow()) await deletePhotos(photoIds).catch(() => undefined)
    document.getElementById('add-supporting')?.focus()
  }

  return (
    <div className="step">
      <header className="step-head">
        <h1 tabIndex={-1}>מי בסיפור?</h1>
        <p className="lede">
          התמונות הן הלב של הספר. ככל שהן ברורות ומגוונות יותר, הדמויות יהיו דומות יותר במציאות ובכל עמוד.
        </p>
      </header>

      <aside className="photo-tips" aria-labelledby="tips-h">
        <h2 id="tips-h">איך בוחרים תמונות טובות</h2>
        <ul>
          <li>3 עד 5 תמונות לכל דמות, מזוויות שונות</li>
          <li>פנים גלויות, באור יום, בלי משקפי שמש</li>
          <li>דמות אחת בכל תמונה, או שהיא ברורה במרכז</li>
          <li>תמונות עדכניות. תינוק של לפני שנתיים הוא כבר ילד אחר</li>
        </ul>
      </aside>

      <CharacterEditor editor={editor} character={protagonist} />

      {supporting.map((character) => (
        <CharacterEditor
          key={character.id}
          editor={editor}
          character={character}
          onRemove={() => setRemoveId(character.id)}
        />
      ))}

      <div className="add-character">
        {supporting.length < MAX_SUPPORTING_CHARACTERS ? (
          <button id="add-supporting" type="button" className="btn btn-secondary" onClick={addSupporting}>
            + הוספת דמות משנה
            <span className="btn-note">({supporting.length} מתוך {MAX_SUPPORTING_CHARACTERS})</span>
          </button>
        ) : (
          <p id="add-supporting" tabIndex={-1} className="muted">
            בשלב זה אפשר עד {MAX_SUPPORTING_CHARACTERS} דמויות משנה.
          </p>
        )}
      </div>

      <div className="form-footer">
        <a className="btn btn-quiet" href={paths.book(project.id, 'setup')}>
          חזרה לסיפור
        </a>
        <a className="btn btn-primary" href={paths.book(project.id, 'overview')}>
          לסקירת הספר
        </a>
      </div>

      <ConfirmDialog
        open={toRemove !== null}
        title="להסיר את הדמות?"
        confirmLabel="כן, להסיר"
        onConfirm={() => void confirmRemove()}
        onCancel={() => setRemoveId(null)}
      >
        <p>
          הדמות <strong>{toRemove ? characterLabel(toRemove, project) : ''}</strong> תוסר מהספר, יחד עם{' '}
          {toRemove?.photos.length ?? 0} התמונות שהועלו עבורה.
        </p>
      </ConfirmDialog>
    </div>
  )
}
