/**
 * "Create the book": sends the draft (text + photos from this browser) to the
 * server, which starts drawing the characters. Returns the new server book.
 */
import type { BookProject } from '../domain/types'
import type { ServerBook } from '../shared/api'
import { getPhotoBlob } from '../storage/repository'
import { api } from './client'

/** The server keeps up to 4 photos per character; the first is the main face photo. */
const MAX_UPLOAD_PHOTOS = 4

export async function createFromDraft(project: BookProject): Promise<ServerBook> {
  const form = new FormData()
  form.append(
    'draft',
    JSON.stringify({
      draftId: project.id,
      readerAge: project.settings.readerAge,
      vocalized: project.settings.vocalized,
      generationPreference: project.settings.generationPreference,
      idea: project.brief.idea,
      theme: project.brief.theme,
      characters: project.characters.map((c) => ({
        id: c.id,
        role: c.role,
        name: c.name,
        kind: c.kind,
        pronouns: c.pronouns,
        appearanceNotes: c.appearanceNotes,
        identifyingFeatures: c.identifyingFeatures,
        clothing: c.clothing,
      })),
    }),
  )
  for (const c of project.characters) {
    for (const photo of c.photos.slice(0, MAX_UPLOAD_PHOTOS)) {
      const blob = await getPhotoBlob(photo.id)
      if (blob) form.append(`photo:${c.id}`, blob, photo.fileName)
    }
  }
  return api<ServerBook>('books', { method: 'POST', body: form })
}
