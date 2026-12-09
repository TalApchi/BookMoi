/**
 * Tiny hash router (#/books, #/book/<id>/setup ...). Hash URLs work on any
 * static host without server configuration, and survive refresh.
 */
import { useEffect, useState } from 'react'

export type BookSection = 'setup' | 'characters' | 'overview'

export type Route =
  | { name: 'home' }
  | { name: 'books' }
  | { name: 'book'; id: string; section: BookSection; focus: string | null }
  | { name: 'not-found' }

const SECTIONS: BookSection[] = ['setup', 'characters', 'overview']

export function parseHash(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  const parts = path.split('/').filter(Boolean)
  if (parts.length === 0) return { name: 'home' }
  if (parts.length === 1 && parts[0] === 'books') return { name: 'books' }
  if (parts[0] === 'book' && parts[1] && SECTIONS.includes(parts[2] as BookSection) && parts.length === 3) {
    const focus = new URLSearchParams(query).get('focus')
    return { name: 'book', id: parts[1], section: parts[2] as BookSection, focus }
  }
  return { name: 'not-found' }
}

export const paths = {
  home: () => '#/',
  books: () => '#/books',
  book: (id: string, section: BookSection, focus?: string) =>
    `#/book/${id}/${section}${focus ? `?focus=${encodeURIComponent(focus)}` : ''}`,
}

export function navigate(href: string): void {
  window.location.hash = href.replace(/^#/, '')
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash))
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}
