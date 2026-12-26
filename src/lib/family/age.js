/**
 * Ages, for sign-up: one file for the app and the server (plain
 * JavaScript with types beside it, like the league rules).
 *
 * Days are 'yyyy-MM-dd' and compared as text, which also settles 29
 * February: someone born on it turns 13 on 1 March.
 */
export const CHILD_DOMAIN = 'child.femataus.com'
/** An under-13 signs in with a Femata ID, not an email: this stands in for it in Firebase. Nothing is ever sent there. */
export const childEmail = (id) => `${String(id).toLowerCase()}@${CHILD_DOMAIN}`
export const isChildEmail = (email) => String(email ?? '').toLowerCase().endsWith(`@${CHILD_DOMAIN}`)

const pad = (n) => String(n).padStart(2, '0')

/** The birthday picked, as a day; null if there is no such day, or it is not a person's. */
export function birthdayOf(year, month, day, today) {
  if (![year, month, day].every(Number.isInteger)) return null
  const d = new Date(Date.UTC(year, month - 1, day))
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null
  const b = `${year}-${pad(month)}-${pad(day)}`
  return b <= today && year >= Number(today.slice(0, 4)) - 110 ? b : null
}

export function isBirthday(b, today) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof b === 'string' ? b : '')
  return !!m && birthdayOf(Number(m[1]), Number(m[2]), Number(m[3]), today) === b
}

/** The day someone turns 13. */
export const turns13 = (birthday) => `${Number(birthday.slice(0, 4)) + 13}${birthday.slice(4)}`
export const isUnder13 = (birthday, today) => today < turns13(birthday)

export function ageOn(birthday, today) {
  return Number(today.slice(0, 4)) - Number(birthday.slice(0, 4)) - (today.slice(5) < birthday.slice(5) ? 1 : 0)
}
