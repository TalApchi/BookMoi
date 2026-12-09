import { useEffect, useState } from 'react'
import { getPhotoBlob } from '../storage/repository'

interface Loaded {
  imageId: string
  url: string | null
  failed: boolean
}

/** Turns a stored photo id into a temporary URL for <img>, and cleans it up. */
export function usePhotoUrl(imageId: string | null | undefined): { url: string | null; failed: boolean } {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  useEffect(() => {
    if (!imageId) return
    let url: string | null = null
    let cancelled = false
    getPhotoBlob(imageId)
      .then((blob) => {
        if (cancelled) return
        if (!blob) return setLoaded({ imageId, url: null, failed: true })
        url = URL.createObjectURL(blob)
        setLoaded({ imageId, url, failed: false })
      })
      .catch(() => !cancelled && setLoaded({ imageId, url: null, failed: true }))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [imageId])
  // Ignore a result that belongs to a previous id.
  if (!imageId || loaded?.imageId !== imageId) return { url: null, failed: false }
  return { url: loaded.url, failed: loaded.failed }
}
