import type { BookStage, ServerBook } from '../../shared/api'

export const STAGE_LABELS: Record<BookStage, string> = {
  characters: 'אישור דמויות',
  story: 'בחירת סיפור',
  writing: 'כותבים',
  illustrating: 'מאיירים',
  review: 'הלקוח עורך',
  ordered: 'הוזמן',
}

/** How the automatic checker did on this book. */
export function judgeStats(b: ServerBook) {
  const pages = [b.cover, ...b.pages].filter((p) => p && p.illustration.attempts.length > 0)
  return {
    pages: pages.length,
    firstTry: pages.filter((p) => p!.illustration.attempts[0]?.judge?.pass).length,
    neverPassed: pages.filter((p) => !p!.illustration.attempts.some((a) => a.judge?.pass)).length,
  }
}
