import { setPersistence, browserLocalPersistence, signInWithCustomToken } from 'firebase/auth'
import { auth } from '@/lib/firebase/config'
import { apiUrl } from '@/lib/native'
import { useAuthStore } from '@/stores/authStore'

/**
 * The app's side of under-13 sign-up and the parent page (api/family.js),
 * and what this device remembers of it.
 */

export class FamilyError extends Error {}

export async function family<T = Record<string, never>>(action: string, body: Record<string, unknown> = {}, signedIn = false): Promise<T> {
  let r: Response
  try {
    r = await fetch(apiUrl('/api/family'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(signedIn && auth.currentUser ? { authorization: `Bearer ${await auth.currentUser.getIdToken()}` } : {}) },
      body: JSON.stringify({ action, ...body }),
    })
  } catch { throw new FamilyError('No connection. Try again.') }
  const out = await r.json().catch(() => ({}))
  if (!r.ok) throw new FamilyError(out.error || 'Something went wrong. Try again.')
  return out as T
}

/** Signs in with the one-time token the server hands back. */
export async function enter(login: string) {
  await setPersistence(auth, browserLocalPersistence).catch(() => {})
  await signInWithCustomToken(auth, login)
}

/** Under 13: no friends, league, teacher or share links. */
export const useChild = () => useAuthStore((s) => !!s.profile?.child)
export const isChildNow = () => !!useAuthStore.getState().profile?.child

/* ── this device ── */

/**
 * The birthday given at sign-up, kept for a day so going back can't
 * change it. The year, and the month and day ('MM-dd') for their birthday
 * celebration, for someone 13 or over; the whole date only while a parent
 * is being asked.
 */
export type Age = { year: number; md?: string } | { birthday: string }
const AGE = 'femata_age'
const ASKED = 'femata_parent_asked'
const DAY = 86_400_000

function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null } catch { return null }
}
function write(key: string, value: unknown) {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)) } catch { /* lasts for this visit */ }
}

export function savedAge(): Age | null {
  const a = read<Age & { at: number }>(AGE)
  if (!a || (Date.now() - a.at > DAY && !savedAsk())) return null
  return a
}
export const saveAge = (a: Age | null) => write(AGE, a && { ...a, at: Date.now() })
/**
 * Starting over (the start or log-in page): a 13-or-over answer is asked
 * again. An under-13 one stays, so a child can't go back and pick an
 * older year.
 */
export function forgetAdultAge() { if (savedAge() && 'year' in savedAge()!) saveAge(null) }

/** The parent who was asked, and this device's token for the answer. */
export interface Asked { token: string; email: string; devLink?: string }
export const savedAsk = () => read<Asked>(ASKED)
export const saveAsk = (a: Asked | null) => write(ASKED, a)

/** An under-13 is using this device, or a parent page is open: no page-view counting. */
export const noAnalytics = () => location.pathname.startsWith('/parent') || !!savedAsk() || isChildNow() || 'birthday' in (savedAge() ?? {})
