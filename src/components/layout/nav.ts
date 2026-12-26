import { LayoutDashboard } from 'lucide-react'
import type { StickerName } from '@/components/stickers/Sticker'
import { FRIENDS_ON } from '@/lib/friends/flag'
import { isChildNow } from '@/lib/family/family'

/**
 * The one list of destinations, shared by the sidebar (desktop) and the
 * bottom tab bar (phone). Kept here rather than in either component so the
 * two cannot drift: a tab added for one is a tab added for both.
 */
export type NavItem = {
  to: string
  icon: StickerName | typeof LayoutDashboard
  label: string
  /** Used where a slot is ~78px wide; falls back to `label`. */
  short?: string
  end?: boolean
}

export const studentNav: NavItem[] = [
  { to: '/student', icon: LayoutDashboard, label: 'Today', end: true },
  { to: '/student/practice', icon: 'metro', label: 'Practice' },
  { to: '/student/library', icon: 'book', label: 'Library' },
  // Friends took League's tab; the league is a row at the top of Friends.
  FRIENDS_ON ? { to: '/student/friends', icon: 'users', label: 'Friends' } : { to: '/student/league', icon: 'trophy', label: 'League' },
]

// A teacher's menu is the studio rail and tab bar (components/teacher/
// layout/pages.ts); this list is kept for anything that asks navFor().
export const teacherNav: NavItem[] = [
  { to: '/teacher', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/teacher/students', icon: 'users', label: 'Students' },
  { to: '/teacher/calendar', icon: 'calendar', label: 'Calendar' },
  { to: '/teacher/review', icon: 'clipboard', label: 'To review', short: 'Review' },
]

/** Only for a student in a studio: assignments, messages, the next lesson. */
export const studioNav: NavItem = { to: '/student/studio', icon: 'gradcap', label: 'Studio' }

const streakNav: NavItem = { to: '/student/streak', icon: 'flame', label: 'Streak' }

export function navFor(role: string | null | undefined, inStudio = false): NavItem[] {
  if (role === 'teacher') return teacherNav
  // Under 13 there are no friends or league: their streak takes the tab.
  if (isChildNow()) return [...studentNav.slice(0, 3), streakNav]
  return inStudio ? [...studentNav, studioNav] : studentNav
}

export function settingsFor(role: string | null | undefined): string {
  return role === 'teacher' ? '/teacher/settings' : '/student/settings'
}

/** Where notifications send people, per role — the dot goes on that tab. */
export function homeFor(role: string | null | undefined): string {
  return role === 'teacher' ? '/teacher' : '/student'
}
