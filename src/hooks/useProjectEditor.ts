/**
 * Loads one project and keeps it saved.
 * Text edits are saved automatically ~0.5s after typing stops;
 * photo changes call saveNow() so the photo and the project stay in sync.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { BookProject } from '../domain/types'
import { getProject, pruneOrphanPhotos, saveProject } from '../storage/repository'
import { toStorageError, type StorageError } from '../storage/errors'

export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

export type LoadState =
  | { status: 'loading' }
  | { status: 'error'; error: StorageError }
  | { status: 'ready' }

const AUTOSAVE_DELAY_MS = 500

export interface ProjectEditor {
  project: BookProject
  update: (change: (project: BookProject) => BookProject) => void
  saveNow: () => Promise<boolean>
  saveState: SaveState
  saveError: StorageError | null
}

export function useProjectEditor(id: string) {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' })
  const [project, setProject] = useState<BookProject | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [saveError, setSaveError] = useState<StorageError | null>(null)

  const latest = useRef<BookProject | null>(null)
  const dirty = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const queue = useRef<Promise<boolean>>(Promise.resolve(true))

  useEffect(() => {
    // The shell is keyed by project id, so this runs once per project.
    let cancelled = false
    ;(async () => {
      try {
        const loaded = await getProject(id)
        await pruneOrphanPhotos(loaded).catch(() => undefined)
        if (cancelled) return
        latest.current = loaded
        setProject(loaded)
        setLoad({ status: 'ready' })
      } catch (error) {
        if (!cancelled) setLoad({ status: 'error', error: toStorageError(error) })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  const saveNow = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current)
    // Saves run one at a time, always writing the newest version.
    queue.current = queue.current.then(async () => {
      if (!dirty.current || !latest.current) return true
      dirty.current = false
      setSaveState('saving')
      try {
        await saveProject(latest.current)
        if (!dirty.current) setSaveState('saved')
        setSaveError(null)
        return true
      } catch (error) {
        dirty.current = true
        setSaveState('error')
        setSaveError(toStorageError(error))
        return false
      }
    })
    return queue.current
  }, [])

  const update = useCallback(
    (change: (project: BookProject) => BookProject) => {
      if (!latest.current) return
      const next = change(latest.current)
      latest.current = next
      dirty.current = true
      setProject(next)
      setSaveState('pending')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void saveNow(), AUTOSAVE_DELAY_MS)
    },
    [saveNow],
  )

  // Flush pending edits when leaving the page or the project.
  useEffect(() => {
    const flush = () => {
      if (dirty.current) void saveNow()
    }
    const onVisibility = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
      flush()
    }
  }, [saveNow])

  const editor: ProjectEditor | null = project
    ? { project, update, saveNow, saveState, saveError }
    : null
  return { load, editor }
}
