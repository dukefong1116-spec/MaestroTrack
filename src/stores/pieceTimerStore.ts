import { create } from 'zustand'

/**
 * Which piece(s) the session clock is running on — the pieces' version of
 * categoryTimerStore. Switching counts from the moment of the switch; while
 * several pieces are picked at once, that stretch is shared evenly.
 * Kept across a reload with the session clock.
 */
type Seconds = Record<string, number>

interface PieceTimerState {
  /** The pieces being practised now. */
  current: string[]
  banked: Seconds
  /** Clock seconds when `current` was picked. */
  since: number
  begin: (ids: string[], atSec: number) => void
  switchTo: (ids: string[], atSec: number) => void
  /** Seconds per piece so far, the live stretch included. */
  secondsAt: (atSec: number) => Seconds
  reset: () => void
}

function bank(banked: Seconds, ids: string[], spent: number): Seconds {
  if (!ids.length || spent <= 0) return banked
  const out = { ...banked }
  for (const id of ids) out[id] = (out[id] ?? 0) + spent / ids.length
  return out
}

export const usePieceTimer = create<PieceTimerState>((set, get) => ({
  current: [],
  banked: {},
  since: 0,
  begin: (ids, atSec) => set({ current: ids, banked: {}, since: Math.max(0, atSec) }),
  switchTo: (ids, atSec) => {
    const { current, banked, since } = get()
    set({ current: ids, banked: bank(banked, current, Math.max(0, atSec - since)), since: Math.max(0, atSec) })
  },
  secondsAt: (atSec) => {
    const { current, banked, since } = get()
    return bank(banked, current, Math.max(0, atSec - since))
  },
  reset: () => set({ current: [], banked: {}, since: 0 }),
}))

const KEY = 'femata_session_pieces'
try {
  const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Pick<PieceTimerState, 'current' | 'banked' | 'since'> | null
  if (c && Array.isArray(c.current) && Number.isFinite(c.since)) usePieceTimer.setState({ current: c.current, banked: c.banked ?? {}, since: c.since })
} catch { /* storage unavailable */ }
usePieceTimer.subscribe((s) => {
  try {
    if (!s.current.length && !Object.keys(s.banked).length) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify({ current: s.current, banked: s.banked, since: s.since }))
  } catch { /* not kept */ }
})
