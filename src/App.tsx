import { useCallback, useEffect, useState } from 'react'
import { api, LOGIN_EVENT, type Me } from './api/client'
import { useRoute } from './routing/router'
import { AdminBook } from './screens/admin/AdminBook'
import { AdminList } from './screens/admin/AdminList'
import { Login } from './screens/Login'
import { MadeShell } from './screens/made/MadeShell'
import { Home } from './screens/Home'
import { MyBooks } from './screens/MyBooks'
import { ProjectShell } from './screens/ProjectShell'
import { SampleBookScreen } from './screens/public/SampleBookScreen'
import { QuestionsPage } from './screens/public/QuestionsPage'
import { WaitingForApproval } from './screens/WaitingForApproval'
import { Notice } from './ui/Notice'
import { AppHeader } from './ui/AppHeader'

type Session = { status: 'checking' } | { status: 'login' } | { status: 'in'; me: Me } | { status: 'offline' }

export default function App() {
  const route = useRoute()
  const routeKey =
    route.name === 'book' || route.name === 'made' ? `${route.id}/${route.section}` : route.name === 'admin-book' ? route.id : route.name === 'sample' ? `sample/${route.slug}` : route.name
  const [session, setSession] = useState<Session>({ status: 'checking' })

  const check = useCallback(async () => {
    try {
      const me = await api<Me | { role: null }>('me')
      setSession(me.role ? { status: 'in', me: me as Me } : { status: 'login' })
    } catch (e) {
      const status = (e as { status?: number }).status
      setSession(status === 401 ? { status: 'login' } : { status: 'offline' })
    }
  }, [])
  useEffect(() => {
    void check()
    const onLogin = () => setSession({ status: 'login' })
    window.addEventListener(LOGIN_EVENT, onLogin)
    return () => window.removeEventListener(LOGIN_EVENT, onLogin)
  }, [check])

  // On every page change: move focus to the page heading so keyboard and
  // screen-reader users start at the top of the new screen.
  useEffect(() => {
    if (route.name === 'book' && route.focus) return // Characters handles its own focus
    window.scrollTo(0, 0)
    const id = window.setTimeout(() => document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true }), 60)
    return () => window.clearTimeout(id)
  }, [routeKey, session.status]) // eslint-disable-line react-hooks/exhaustive-deps

  if (session.status === 'checking') return null
  // Public pages: anyone may look at the homepage and the sample books (and Google may index them).
  // Making a book needs a Google sign-in and Tal's approval, because every book costs real money to draw.
  const isPublic = route.name === 'home' || route.name === 'sample' || route.name === 'questions'
  if (session.status === 'login' && !isPublic) return <Login onDone={() => void check()} />
  const me = session.status === 'in' ? session.me : null
  const isAdmin = me?.role === 'admin'

  return (
    <>
      <AppHeader route={route} me={me} />
      {me?.mode === 'mock' && (
        <p className="mock-banner" role="note">
          מצב בדיקה: הציורים והסיפור הם דמה, בלי בינה מלאכותית ובלי עלות.
        </p>
      )}
      {isAdmin && me && !me.persistentStorage && (
        <p className="mock-banner storage-banner" role="alert">
          אזהרה למנהל: אין אחסון קבוע (Volume). כל עדכון של האתר ימחק את כל הספרים. ב-Railway: Attach Volume עם הנתיב /data.
        </p>
      )}
      {route.name === 'home' && <Home />}
      {route.name === 'questions' && <QuestionsPage />}
      {route.name === 'sample' && <SampleBookScreen key={route.slug} slug={route.slug} />}
      {route.name === 'books' && <MyBooks />}
      {/* key: a different project gets a fresh editor; switching steps keeps the same one. */}
      {route.name === 'book' && me && !me.canCreate && <WaitingForApproval me={me} />}
      {route.name === 'book' && me?.canCreate && me.previewsLeft === 0 && <PreviewUsed />}
      {route.name === 'book' && me?.canCreate && <ProjectShell key={route.id} id={route.id} section={route.section} focus={route.focus} />}
      {route.name === 'made' && <MadeShell key={route.id} id={route.id} section={route.section} />}
      {route.name === 'admin' && (isAdmin ? <AdminList /> : <NoAccess />)}
      {route.name === 'admin-book' && (isAdmin ? <AdminBook key={route.id} id={route.id} /> : <NoAccess />)}
      {route.name === 'not-found' && (
        <main id="main" className="page">
          <h1 tabIndex={-1}>הדף לא נמצא</h1>
          <a className="btn btn-quiet" href="/#/books">
            חזרה לספרים שלי
          </a>
        </main>
      )}
    </>
  )
}

/** The free taste is used: say so before the parent fills in a new book, not after. */
function PreviewUsed() {
  return (
    <div className="page preview-used">
      <Notice
        tone="info"
        title="כבר יש לכם ספר שעוד לא הוזמן"
        action={
          <a className="btn btn-secondary btn-sm" href="/#/books">
            לספרים שלי
          </a>
        }
      >
        <p>הטעימה בחינם היא ספר אחד בכל פעם. אפשר להמשיך את הספר הזה ולהזמין אותו, ואז להתחיל ספר חדש.</p>
      </Notice>
    </div>
  )
}

function NoAccess() {
  return (
    <main id="main" className="page">
      <h1 tabIndex={-1}>הדף הזה רק למנהל</h1>
    </main>
  )
}
