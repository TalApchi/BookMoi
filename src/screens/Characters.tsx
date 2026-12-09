import { useEffect, useState } from 'react'
import { characterLabel, createCharacter, protagonistOf, supportingOf } from '../domain/project'
import { MAX_SUPPORTING_CHARACTERS, type Character } from '../domain/types'
import type { ProjectEditor } from '../hooks/useProjectEditor'
import { deletePhotos } from '../storage/repository'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Photo } from '../ui/Photo'
import { CharacterEditor } from './CharacterEditor'

function Avatar({ character, label, active, onSelect }: { character: Character; label: string; active: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      className={`avatar ${active ? 'is-active' : ''} ${character.role === 'protagonist' ? 'is-lead' : ''}`}
      aria-pressed={active}
      onClick={onSelect}
    >
      <Photo imageId={character.photos[0]?.id} alt="" className="avatar-img" placeholder={label.slice(0, 1)} />
      <span className="avatar-name">{label}</span>
      <span className="sr-only">{character.role === 'protagonist' ? ' (הדמות הראשית)' : ' (דמות משנה)'}</span>
    </button>
  )
}

export function Characters({ editor, focus }: { editor: ProjectEditor; focus: string | null }) {
  const { project, update, saveNow } = editor
  const protagonist = protagonistOf(project)
  const supporting = supportingOf(project)
  const [activeId, setActiveId] = useState<string>(() =>
    focus && project.characters.some((c) => c.id === focus) ? focus : protagonist.id,
  )
  const active = project.characters.find((c) => c.id === activeId) ?? protagonist
  const [removeId, setRemoveId] = useState<string | null>(null)
  const toRemove = project.characters.find((c) => c.id === removeId) ?? null

  // Arriving from the overview's "edit" link: start on that character's heading.
  useEffect(() => {
    if (!focus) return
    const id = window.setTimeout(() => document.getElementById('char-title')?.focus(), 60)
    return () => window.clearTimeout(id)
  }, [focus])

  function select(id: string) {
    setActiveId(id)
    requestAnimationFrame(() => document.getElementById('char-title')?.focus())
  }

  function addSupporting() {
    const character = createCharacter('supporting')
    update((p) => ({ ...p, characters: [...p.characters, character] }))
    void saveNow()
    select(character.id)
  }

  async function confirmRemove() {
    if (!toRemove) return
    const photoIds = toRemove.photos.map((p) => p.id)
    update((p) => ({ ...p, characters: p.characters.filter((c) => c.id !== toRemove.id) }))
    setRemoveId(null)
    select(protagonist.id)
    if (await saveNow()) await deletePhotos(photoIds).catch(() => undefined)
  }

  return (
    <div className="step step-characters">
      <h1 className="sr-only" tabIndex={-1}>
        הדמויות בספר
      </h1>
      <div className="avatars" role="group" aria-label="בחירת דמות לעריכה">
        <Avatar character={protagonist} label={characterLabel(protagonist, project)} active={active.id === protagonist.id} onSelect={() => select(protagonist.id)} />
        {supporting.map((c) => (
          <Avatar key={c.id} character={c} label={characterLabel(c, project)} active={active.id === c.id} onSelect={() => select(c.id)} />
        ))}
        {supporting.length < MAX_SUPPORTING_CHARACTERS && (
          <button id="add-supporting" type="button" className="avatar avatar-add" onClick={addSupporting}>
            <span className="avatar-img" aria-hidden="true">
              +
            </span>
            <span className="avatar-name">עוד דמות</span>
            <span className="sr-only"> (הוספת דמות משנה, {supporting.length} מתוך {MAX_SUPPORTING_CHARACTERS})</span>
          </button>
        )}
      </div>

      <CharacterEditor
        key={active.id}
        editor={editor}
        character={active}
        onRemove={active.role === 'supporting' ? () => setRemoveId(active.id) : undefined}
      />

      <ConfirmDialog
        open={toRemove !== null}
        title="להסיר את הדמות?"
        confirmLabel="כן, להסיר"
        onConfirm={() => void confirmRemove()}
        onCancel={() => setRemoveId(null)}
      >
        <p>
          הדמות <strong>{toRemove ? characterLabel(toRemove, project) : ''}</strong> תוסר מהספר, יחד עם {toRemove?.photos.length ?? 0}{' '}
          התמונות שהועלו עבורה.
        </p>
      </ConfirmDialog>
    </div>
  )
}
