import type { CharacterKind, ClothingPolicy, GenerationPreference, Pronouns, ReaderAge } from './types'

export const KIND_LABELS: Record<CharacterKind, string> = {
  child: 'ילד או ילדה',
  adult: 'מבוגר או מבוגרת',
  pet: 'חיית מחמד',
  fictional: 'דמות דמיונית',
}

export const PRONOUN_LABELS: Record<Pronouns, string> = {
  he: 'לשון זכר (הוא)',
  she: 'לשון נקבה (היא)',
}

export const CLOTHING_LABELS: Record<ClothingPolicy, { title: string; hint: string }> = {
  'keep-reference': {
    title: 'לשמור על הבגדים מהתמונות',
    hint: 'מתאים לתלבושת אהובה או מזוהה במיוחד.',
  },
  'story-appropriate': {
    title: 'להתאים בגדים לסיפור',
    hint: 'פיג׳מה בלילה, מעיל בשלג, בגד ים בים.',
  },
}

export const GENERATION_LABELS: Record<GenerationPreference, { title: string; hint: string }> = {
  suggestions: {
    title: 'קודם להציע לי כמה כיווני סיפור',
    hint: 'תקבלו כמה הצעות קצרות ותבחרו אחת לפני שנכתב הספר.',
  },
  direct: {
    title: 'ישר לטיוטה מלאה',
    hint: 'הספר ייכתב ויאויר על בסיס מה שכתבתם, ואפשר לערוך אחר כך.',
  },
}

export const AGE_HINTS: Record<ReaderAge, string> = {
  2: 'מילים בודדות ומשפטים קצרצרים, הרבה חזרות',
  3: 'משפטים קצרים, עלילה פשוטה וחמה',
  4: 'עלילה קטנה עם התחלה, אמצע וסוף',
  5: 'קצת יותר טקסט, רגשות ובעיה לפתור',
  6: 'סיפור עשיר יותר, מתאים לקריאה ראשונה',
}

export const IDEA_INSPIRATIONS: string[] = [
  'יום ראשון בגן החדש',
  'הרפתקה בחצר עם הכלב',
  'מסע לירח בפיג׳מה',
  'לילה ראשון בלי מוצץ',
  'ביקור אצל סבא וסבתא',
  'מגיע אח או אחות חדשים',
]

export const THEME_INSPIRATIONS: string[] = ['אומץ', 'חברות', 'שיתוף', 'סקרנות', 'להתמודד עם פחד', 'אהבה למשפחה']

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  )
}
