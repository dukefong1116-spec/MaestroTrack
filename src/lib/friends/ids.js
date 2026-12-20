/**
 * Femata IDs: what one may look like. The same check in the app (as you
 * type) and on the server (which is the one that counts).
 *
 * Shown as typed, matched whatever the capitals. Chosen once, then kept.
 */
export const ID_MAX = 15
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_]{3,14}$/
/** Names that would pass for Femata itself. */
const RESERVED = /^(femata|admin|support|help|official|teacher|staff|moderator)(_|\d|$)/i

export const cleanId = (raw) => String(raw ?? '').trim().replace(/^@/, '')

/** What's wrong with an ID, in words; null when it's fine. */
export function idProblem(id) {
  if (id.length < 4) return 'Use at least 4 letters or numbers.'
  if (id.length > ID_MAX) return `Use ${ID_MAX} letters or fewer.`
  if (!ID_RE.test(id)) return 'Only letters, numbers and _ work, starting with a letter or number.'
  if (RESERVED.test(id)) return 'That one is taken. Try another.'
  return null
}
