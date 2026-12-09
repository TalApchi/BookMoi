import { useId, useState } from 'react'

interface CompareSliderProps {
  photoSrc: string
  photoAlt: string
  artSrc: string
  artAlt: string
  photoLabel: string
  artLabel: string
}

/**
 * Photo on the right, illustration on the left, a handle in between.
 * It is a real range input, so it works with mouse, touch and arrow keys.
 */
export function CompareSlider({ photoSrc, photoAlt, artSrc, artAlt, photoLabel, artLabel }: CompareSliderProps) {
  const [split, setSplit] = useState(50) // % of the frame showing the photo, measured from the right
  const id = useId()
  return (
    <figure className="compare">
      <div className="compare-frame" style={{ '--split': `${split}%` } as React.CSSProperties}>
        <img className="compare-art" src={artSrc} alt={artAlt} draggable={false} />
        <img className="compare-photo" src={photoSrc} alt={photoAlt} draggable={false} />
        <span className="compare-line" aria-hidden="true" />
        <input
          id={id}
          className="compare-range"
          type="range"
          min={5}
          max={95}
          value={split}
          aria-label="הזזת קו ההשוואה בין התמונה לאיור"
          aria-valuetext={`${split}% תמונה, ${100 - split}% איור`}
          onChange={(e) => setSplit(Number(e.target.value))}
        />
        <span className="compare-handle" aria-hidden="true">
          <svg width="24" height="14" viewBox="0 0 24 14">
            <path d="M7 1L1 7l6 6M17 1l6 6-6 6" stroke="currentColor" strokeWidth="2" fill="none" />
          </svg>
        </span>
      </div>
      <figcaption className="compare-labels">
        <span>{photoLabel}</span>
        <span>{artLabel}</span>
      </figcaption>
    </figure>
  )
}
