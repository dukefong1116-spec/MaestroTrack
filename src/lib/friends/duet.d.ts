export const DUET_MIN: number
export const DUET_MAX: number
export const FRIENDS_MAX: number
export const MILESTONES: number[]
export const KEEP_DAYS: number
export function addDays(day: string, n: number): string
export function localDay(nowMs: number, offsetMin: number): string
export function pairOf(a: string, b: string): string
export function coveredDays(minutes: Record<string, number> | undefined, holds: Iterable<string> | undefined, from: string, to: string): string[]
export function duetCount(a: string[], b: string[], startedAt: string | undefined, todayA: string, todayB: string, prev?: { count: number; through?: string }): { count: number; through?: string }
export function duetToday(mine: string[] | undefined, theirs: string[] | undefined, day: string): 'both' | 'me' | 'them' | 'neither'
export function milestoneFor(count: number): number
export interface DuetPractice { covered: string[]; today: string; tz: number }
export function duetAfter(
  f: { members: [string, string]; days?: Record<string, string[]>; tz?: Record<string, number>; duet?: { on: boolean; startedAt?: string; count: number; best: number; through?: string; milestone?: number } },
  practice: Record<string, DuetPractice | undefined>,
): { days: Record<string, string[]>; tz: Record<string, number>; duet: { on: boolean; startedAt?: string; count: number; best: number; through?: string; milestone?: number } }
