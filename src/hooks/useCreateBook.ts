import { useState } from 'react'
import { createProject } from '../domain/project'
import { navigate, paths } from '../routing/router'
import { saveProject } from '../storage/repository'
import { toStorageError, type StorageError } from '../storage/errors'

/** Creates an empty draft and opens its first step. Used by the homepage and My books. */
export function useCreateBook() {
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<StorageError | null>(null)
  async function create() {
    setCreating(true)
    setError(null)
    try {
      const project = await saveProject(createProject())
      navigate(paths.book(project.id, 'characters'))
    } catch (e) {
      setError(toStorageError(e))
      setCreating(false)
    }
  }
  return { create, creating, error }
}
