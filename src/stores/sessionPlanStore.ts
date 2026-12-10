import { create } from 'zustand'
import type { PlanItem } from '@/types'

/**
 * What a session in progress carries besides its clock: how it is being
 * timed, its plan and what has been ticked, its name, the tools left open,
 * and any pieces added part-way (finished off after saving). On the device
 * only, kept across a reload like the clock, and cleared when the session
 * is saved or discarded.
 */
export type ToolId = 'metronome' | 'tuner' | 'notes' | 'recordings' | 'timer' | 'counter'
export type SessionStep = PlanItem & { done: boolean; doneAt?: number }

interface SessionPlanState {
  mode: 'free' | 'timed'
  /** Timed practice's goal, in minutes. */
  goalMin: number
  /** The goal's chime has played. */
  rung: boolean
  steps: SessionStep[]
  /** Set only when renamed. */
  title: string | null
  tools: ToolId[]
  /** Pieces created by name during this session. */
  newPieces: string[]
  setUp: (p: { mode: 'free' | 'timed'; goalMin: number; steps: PlanItem[] }) => void
  toggleStep: (id: string) => void
  /** The plan changed mid-session: ticks kept on the steps that stay. */
  editSteps: (items: PlanItem[]) => void
  setTitle: (title: string | null) => void
  toggleTool: (id: ToolId) => void
  closeTool: (id: ToolId) => void
  addNewPiece: (id: string) => void
  ring: () => void
  reset: () => void
}

const EMPTY = { mode: 'free' as const, goalMin: 0, rung: false, steps: [] as SessionStep[], title: null, tools: [] as ToolId[], newPieces: [] as string[] }

export const useSessionPlan = create<SessionPlanState>((set, get) => ({
  ...EMPTY,
  setUp: ({ mode, goalMin, steps }) => set({ ...EMPTY, mode, goalMin, steps: steps.map((s) => ({ ...s, done: false })) }),
  // Ticked steps go to the bottom, in the order they were ticked.
  editSteps: (items) => set({ steps: items.map((i) => {
    const was = get().steps.find((s) => s.id === i.id)
    return { ...i, done: was?.done ?? false, ...(was?.doneAt ? { doneAt: was.doneAt } : {}) }
  }) }),
  toggleStep: (id) => set({ steps: get().steps.map((s) => (s.id === id ? { ...s, done: !s.done, doneAt: s.done ? undefined : Date.now() } : s)) }),
  setTitle: (title) => set({ title: title?.trim() ? title.trim().slice(0, 60) : null }),
  toggleTool: (id) => {
    const on = get().tools
    set({ tools: on.includes(id) ? on.filter((t) => t !== id) : [...on, id] })
  },
  closeTool: (id) => set({ tools: get().tools.filter((t) => t !== id) }),
  addNewPiece: (id) => set({ newPieces: [...get().newPieces, id] }),
  ring: () => set({ rung: true }),
  reset: () => set({ ...EMPTY }),
}))

/** Open steps first (as planned), then ticked ones in the order ticked. */
export function orderedSteps(steps: SessionStep[]): SessionStep[] {
  return [...steps.filter((s) => !s.done), ...steps.filter((s) => s.done).sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0))]
}

const KEY = 'femata_session_plan'
try {
  const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SessionPlanState> | null
  if (c && (c.mode === 'free' || c.mode === 'timed')) {
    useSessionPlan.setState({
      mode: c.mode, goalMin: Number(c.goalMin) || 0, rung: !!c.rung,
      steps: Array.isArray(c.steps) ? c.steps : [], title: c.title ?? null,
      tools: Array.isArray(c.tools) ? c.tools : [], newPieces: Array.isArray(c.newPieces) ? c.newPieces : [],
    })
  }
} catch { /* storage unavailable */ }
useSessionPlan.subscribe((s) => {
  try {
    const empty = s.mode === 'free' && !s.steps.length && !s.title && !s.tools.length && !s.newPieces.length
    if (empty) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify({ mode: s.mode, goalMin: s.goalMin, rung: s.rung, steps: s.steps, title: s.title, tools: s.tools, newPieces: s.newPieces }))
  } catch { /* not kept */ }
})
