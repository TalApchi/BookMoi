/**
 * Tiny hash router (#/books, #/book/<id>/setup ...). Hash URLs work on any
 * static host without server configuration, and survive refresh.
 */
import { useEffect, useState } from 'react'

export type BookSection = 'setup' | 'characters' | 'overview'

/** Steps of a book after it was sent to the server ("made"). */
export type MadeSection = 'characters' | 'story' | 'book' | 'order' | 'status'

export type Route =
  | { name: 'home' }
  | { name: 'books' }
  | { name: 'book'; id: string; section: BookSection; focus: string | null }
  | { name: 'made'; id: string; section: MadeSection }
  | { name: 'sample'; slug: string }
  | { name: 'admin' }
  | { name: 'admin-book'; id: string }
  | { name: 'questions' }
  | { name: 'not-found' }

const SECTIONS: BookSection[] = ['setup', 'characters', 'overview']
const MADE_SECTIONS: MadeSection[] = ['characters', 'story', 'book', 'order', 'status']

export function parseHash(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  const parts = path.split('/').filter(Boolean)
  if (parts.length === 0) return { name: 'home' }
  if (parts.length === 1 && parts[0] === 'books') return { name: 'books' }
  if (parts[0] === 'book' && parts[1] && SECTIONS.includes(parts[2] as BookSection) && parts.length === 3) {
    const focus = new URLSearchParams(query).get('focus')
    return { name: 'book', id: parts[1], section: parts[2] as BookSection, focus }
  }
  if (parts[0] === 'b' && parts[1] && MADE_SECTIONS.includes(parts[2] as MadeSection) && parts.length === 3) {
    return { name: 'made', id: parts[1], section: parts[2] as MadeSection }
  }
  if (parts[0] === 'sample' && parts[1] && parts.length === 2) return { name: 'sample', slug: parts[1] }
  if (parts[0] === 'admin' && parts.length === 1) return { name: 'admin' }
  if (parts[0] === 'admin' && parts[1] && parts.length === 2) return { name: 'admin-book', id: parts[1] }
  return { name: 'not-found' }
}

export const paths = {
  home: () => '#/',
  books: () => '#/books',
  book: (id: string, section: BookSection, focus?: string) =>
    `#/book/${id}/${section}${focus ? `?focus=${encodeURIComponent(focus)}` : ''}`,
  made: (id: string, section: MadeSection) => `#/b/${id}/${section}`,
  sample: (slug: string) => `#/sample/${slug}`,
  admin: () => '#/admin',
  adminBook: (id: string) => `#/admin/${id}`,
}

export function navigate(href: string): void {
  window.location.hash = href.replace(/^#/, '')
}

/** Pages with a real address (not #), so Google can index them. Everything else lives behind # on "/". */
const PATH_ROUTES: Record<string, Route> = { '/questions': { name: 'questions' } }

function currentRoute(): Route {
  const byPath = PATH_ROUTES[window.location.pathname.replace(/\/+$/, '')]
  const hash = window.location.hash
  if (byPath && (!hash || hash === '#' || hash === '#/')) return byPath
  // "/questions#/books" (a # link followed from a real-address page): the app's # pages live on "/".
  if (byPath || window.location.pathname !== '/') {
    if (window.location.pathname !== '/') window.history.replaceState(null, '', '/' + hash)
  }
  return parseHash(window.location.hash)
}

export function useRoute(): Route {
  const [route, setRoute] = useState(currentRoute)
  useEffect(() => {
    const onChange = () => setRoute(currentRoute())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}
