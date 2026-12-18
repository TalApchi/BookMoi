import { useEffect } from 'react'
import { FAQ, faqJsonLd } from '../../content/faq'

/** /questions: a real address (not #), so Google can find and show these answers. */
export function QuestionsPage() {
  useEffect(() => {
    document.title = 'שאלות נפוצות על ספר ילדים אישי | בדמותי'
    const tag = document.createElement('script')
    tag.type = 'application/ld+json'
    tag.textContent = faqJsonLd()
    document.head.appendChild(tag)
    return () => tag.remove()
  }, [])
  return (
    <main id="main" className="home-faq questions-page">
      <h1 tabIndex={-1}>שאלות נפוצות על ספר ילדים אישי</h1>
      <div className="faq-list">
        {FAQ.map(({ q, a }) => (
          <details key={q} className="faq-item">
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
      <p className="questions-more">
        לא מצאתם תשובה? <a href="/#/?to=feedback">כתבו לנו</a> ונחזור אליכם.
      </p>
    </main>
  )
}
