import { create } from 'zustand'
import type { NextPlan } from '@/types'

/**
 * The plan waiting for the next session (practicePlans/{uid}), held once
 * for the whole app: the prep page, Today and the reminders all read it.
 * Filled by useStudentData's subscription.
 */
interface PlanState {
  next: NextPlan | null
  /** True once the first answer has arrived. */
  loaded: boolean
  set: (next: NextPlan | null) => void
  reset: () => void
}

export const usePlanStore = create<PlanState>((set) => ({
  next: null,
  loaded: false,
  set: (next) => set({ next, loaded: true }),
  reset: () => set({ next: null, loaded: false }),
}))
