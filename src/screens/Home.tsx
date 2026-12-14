import { useCreateBook } from '../hooks/useCreateBook'
import { CompareSlider } from '../ui/CompareSlider'
import { StorageNotice } from '../ui/Notice'
import { paths } from '../routing/router'
import { SAMPLE_BOOKS } from '../samples'
import { FeedbackForm } from './public/FeedbackForm'
import { FAQ, faqJsonLd } from '../content/faq'
import { useEffect } from 'react'

// Relative to the site's base, so it works on any host or sub-path.
const SAMPLE = `${import.meta.env.BASE_URL}samples`
const BOOKS = `${SAMPLE}/books`

const STEPS = [
  { title: 'מעלים תמונות', text: 'של הילד, הכלב, סבתא, או כל מי שצריך להיות בסיפור.' },
  { title: 'מספרים רעיון', text: 'משפט אחד מספיק. אפשר גם לבקש כמה הצעות.' },
  { title: 'מאשרים דמויות', text: 'רואים אותן מאוירות ומאשרים לפני שממשיכים.' },
  { title: 'עוברים על הספר', text: 'משנים עמוד, או מבקשים שהעלילה תתעדכן.' },
  { title: 'מזמינים הביתה', text: 'ספר מודפס בכריכה קשה, אחרי בדיקה ידנית.' },
]

export function Home() {
  const { create, creating, error } = useCreateBook()

  // The questions above, as Google structured data (only while the homepage is shown).
  useEffect(() => {
    const tag = document.createElement('script')
    tag.type = 'application/ld+json'
    tag.textContent = faqJsonLd()
    document.head.appendChild(tag)
    return () => tag.remove()
  }, [])
  const startButton = (extra = '') => (
    <button type="button" className={`btn btn-primary btn-lg ${extra}`} onClick={() => void create()} disabled={creating}>
      {creating ? 'פותחים ספר חדש…' : 'מתחילים ספר חדש'}
    </button>
  )

  return (
    <main id="main" className="home">
      <section className="home-hero" aria-labelledby="hero-title">
        <div className="home-hero-copy">
          <h1 id="hero-title" tabIndex={-1}>
            <span className="hero-kicker">ספר ילדים אישי, מאויר ומנוקד</span>
            <span className="hero-line">הילד שלכם.</span>
            <span className="hero-line">הגיבור של הספר.</span>
          </h1>
          <p className="home-lede">
            ספר ילדים מותאם אישית: מעלים כמה תמונות, מספרים רעיון במשפט אחד או בעמוד שלם, ומקבלים ספר מאויר בכריכה קשה לגילאי 2 עד 6,
            שבו כולם מזהים את הגיבור או הגיבורה מהעמוד הראשון. מתנה ליום הולדת שנשארת על המדף שנים.
          </p>
          <div className="home-actions">
            {startButton()}
            <a href="#how" className="link-quiet" onClick={(e) => {
              e.preventDefault()
              document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' })
            }}>
              איך זה עובד
            </a>
          </div>
          {error && <StorageNotice error={error} />}
        </div>
        <div className="home-hero-art">
          <div className="pasted pasted-hero">
            <span className="tape tape-hero" aria-hidden="true" />
            <CompareSlider
              photoSrc={`${SAMPLE}/kid-photo.jpg`}
              photoAlt="תמונה לדוגמה של ילדה"
              artSrc={`${SAMPLE}/kid-art.jpg`}
              artAlt="איור לדוגמה של אותה ילדה"
              photoLabel="התמונה שלכם"
              artLabel="ובספר"
            />
          </div>
          <span className="hand-note hand-note-hero" aria-hidden="true">
            החליקו להשוואה
          </span>
          <p className="sample-label">ילדה בדויה: התמונה והאיור נוצרו במערכת שלנו</p>
        </div>
      </section>

      <section className="home-approve" aria-labelledby="approve-title">
        <div className="home-approve-copy">
          <h2 id="approve-title">
            קודם מאשרים את הדמויות.
            <br />
            אחר כך נולד הספר.
          </h2>
          <p>
            לפני שמאיירים עמוד אחד, אתם רואים כל דמות ומאשרים אותה. מה שסימנתם, תלתלים, נמשים, כתם על האוזן, נשמר בכל עמוד ועמוד.
          </p>
        </div>
        <div className="home-approve-art" aria-label="דוגמה: תמונה ואיור של ילדה ושל כלב">
          <div className="pasted pasted-a">
            <span className="tape" aria-hidden="true" />
            <img src={`${SAMPLE}/kid-photo.jpg`} alt="תמונה לדוגמה של ילדה" />
          </div>
          <div className="wash wash-apricot">
            <img src={`${SAMPLE}/kid-art.jpg`} alt="האיור שלה בספר" />
          </div>
          <div className="pasted pasted-b">
            <span className="tape" aria-hidden="true" />
            <img src={`${SAMPLE}/dog-photo.jpg`} alt="תמונה לדוגמה של הכלב שוקו" />
          </div>
          <div className="wash wash-teal">
            <img src={`${SAMPLE}/dog-art.jpg`} alt="איור לדוגמה של שוקו" />
          </div>
          <span className="hand-note hand-note-ok" aria-hidden="true">
            אושר ✓
          </span>
          <p className="sample-label">דוגמה</p>
        </div>
      </section>

      <section id="how" className="home-how" aria-labelledby="how-title" tabIndex={-1}>
        <h2 id="how-title">איך נולד ספר</h2>
        <svg className="how-path" viewBox="0 0 1260 30" preserveAspectRatio="none" aria-hidden="true">
          <path d="M4 18C200 4 400 26 640 14S1060 6 1256 16" stroke="#A89D8C" strokeWidth="2" strokeDasharray="6 8" fill="none" />
        </svg>
        <ol className="how-steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <b aria-hidden="true">{i + 1}</b>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="sample" className="home-samples" aria-labelledby="sample-title" tabIndex={-1}>
        <h2 id="sample-title">ספרי ילדים אישיים לדוגמה. אפשר לדפדף בהם עד הסוף.</h2>
        <p className="home-samples-lede">
          כל ספר כאן נוצר במערכת מהתחלה ועד הסוף, בדיוק כמו ספר שתזמינו: אותו סיפור מנוקד, אותם איורים, בלי שום ליטוש ידני. הילדים
          והחיות בדויים, וגם ה"תמונות" שלהם נוצרו במחשב.
        </p>
        <ul className="sample-shelf">
          {SAMPLE_BOOKS.map((b) => (
            <li key={b.slug}>
              <a className="sample-card" href={paths.sample(b.slug)}>
                <span className="sample-card-cover">
                  <img src={`${BOOKS}/${b.slug}/${b.cover}`} alt={`כריכת ספר הילדים האישי "${b.title}"`} loading="lazy" />
                </span>
                <span className="sample-card-from" aria-hidden="true">
                  <img src={`${BOOKS}/${b.slug}/${b.heroPhoto}`} alt="" loading="lazy" />
                  <span>←</span>
                  <img src={`${BOOKS}/${b.slug}/${b.heroArt}`} alt="" loading="lazy" />
                </span>
                <b className="sample-card-title">{b.title}</b>
                <span className="sample-card-meta">
                  {b.cast} · לגילאי {b.age}
                </span>
                <span className="sample-card-open">לדפדף בספר ←</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section id="faq" className="home-faq" aria-labelledby="faq-title" tabIndex={-1}>
        <h2 id="faq-title">שאלות נפוצות על ספר ילדים אישי</h2>
        <div className="faq-list">
          {FAQ.map(({ q, a }) => (
            <details key={q} className="faq-item">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="feedback" className="home-feedback" aria-labelledby="feedback-title" tabIndex={-1}>
        <div className="home-feedback-copy">
          <h2 id="feedback-title">האתר עוד בהרצה. נשמח לשמוע מכם.</h2>
          <p>
            אנחנו בונים את בדמותי עכשיו, ויצירת ספרים פתוחה בינתיים רק לקבוצה קטנה. ספרו לנו מה חשבתם על הדוגמאות, או השאירו מייל ונזמין
            אתכם לנסות.
          </p>
        </div>
        <FeedbackForm />
      </section>

      <section className="home-cta" aria-labelledby="cta-title">
        <h2 id="cta-title">
          יש לכם תמונה טובה?
          <br />
          זה כל מה שצריך כדי להתחיל.
        </h2>
        {startButton('btn-apricot')}
      </section>
    </main>
  )
}
