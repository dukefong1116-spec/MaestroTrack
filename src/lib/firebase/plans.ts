import { doc, setDoc, type Unsubscribe } from 'firebase/firestore'
import { db } from './config'
import { onServerSnapshot } from './snapshotError'
import type { NextPlan, PlanItem } from '@/types'

/**
 * practicePlans/{uid}: the plan waiting for a student's next session.
 *
 * One document per student, keyed by their uid, readable only by them —
 * there is no rule that lets a teacher in (see firestore.rules). The plan
 * a session was actually played to is copied onto that session when it is
 * saved; this holds only what comes next.
 */
const COL = 'practicePlans'
export const PLAN_MAX = 20

/** Only the fields the rules allow, each step trimmed and bounded. */
function clean(list: PlanItem[]): PlanItem[] {
  return list
    .map((i) => ({ id: String(i.id).slice(0, 40), text: String(i.text).trim().slice(0, 120), source: i.source, ...(i.ref ? { ref: String(i.ref).slice(0, 60) } : {}) }))
    .filter((i) => i.text)
    .slice(0, PLAN_MAX)
}

export function subscribeNextPlan(userId: string, callback: (plan: NextPlan | null) => void): Unsubscribe {
  return onServerSnapshot(doc(db, COL, userId), (snap) => {
    const d = snap.data() as Partial<NextPlan> | undefined
    callback(d ? { userId, items: d.items ?? [], leftover: d.leftover ?? [], updatedAt: d.updatedAt ?? '' } : null)
  }, () => callback(null))
}

export async function saveNextPlan(userId: string, plan: { items: PlanItem[]; leftover: PlanItem[] }): Promise<void> {
  await setDoc(doc(db, COL, userId), {
    userId,
    items: clean(plan.items),
    leftover: clean(plan.leftover),
    updatedAt: new Date().toISOString(),
  })
}
