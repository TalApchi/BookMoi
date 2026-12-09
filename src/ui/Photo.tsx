import { usePhotoUrl } from '../hooks/usePhotoUrl'

interface PhotoProps {
  imageId: string | null | undefined
  alt: string
  className?: string
  /** Shown when there is no photo yet. */
  placeholder?: string
}

export function Photo({ imageId, alt, className = '', placeholder }: PhotoProps) {
  const { url, failed } = usePhotoUrl(imageId)
  if (!imageId || failed) {
    return (
      <span className={`photo photo-empty ${className}`} role={failed ? 'img' : undefined} aria-label={failed ? 'התמונה לא נטענה' : undefined}>
        {failed ? '!' : placeholder ?? ''}
      </span>
    )
  }
  return url ? (
    <img className={`photo ${className}`} src={url} alt={alt} />
  ) : (
    <span className={`photo photo-loading ${className}`} aria-hidden="true" />
  )
}
