import { useEffect } from 'react'
import { useRoute } from './routing/router'
import { Home } from './screens/Home'
import { MyBooks } from './screens/MyBooks'
import { ProjectShell } from './screens/ProjectShell'
import { AppHeader } from './ui/AppHeader'

export default function App() {
  const route = useRoute()
  const routeKey = route.name === 'book' ? `${route.id}/${route.section}` : route.name

  // On every page change: move focus to the page heading so keyboard and
  // screen-reader users start at the top of the new screen.
  useEffect(() => {
    if (route.name === 'book' && route.focus) return // Characters handles its own focus
    window.scrollTo(0, 0)
    const id = window.setTimeout(() => document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true }), 60)
    return () => window.clearTimeout(id)
  }, [routeKey]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <AppHeader route={route} />
      {route.name === 'home' && <Home />}
      {route.name === 'books' && <MyBooks />}
      {/* key: a different project gets a fresh editor; switching steps keeps the same one. */}
      {route.name === 'book' && <ProjectShell key={route.id} id={route.id} section={route.section} focus={route.focus} />}
      {route.name === 'not-found' && (
        <main id="main" className="page">
          <h1 tabIndex={-1}>הדף לא נמצא</h1>
          <a className="btn btn-quiet" href="#/books">
            חזרה לספרים שלי
          </a>
        </main>
      )}
    </>
  )
}
