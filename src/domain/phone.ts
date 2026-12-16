/** +972501234567 → 050-1234567 */
export function localPhone(p: string) {
  const d = p.replace(/^\+972/, '0')
  return /^05\d{8}$/.test(d) ? `${d.slice(0, 3)}-${d.slice(3)}` : p
}
