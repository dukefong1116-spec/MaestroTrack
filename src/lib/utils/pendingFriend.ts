/**
 * A friend's invite code held across a sign-up, like pendingInvite for
 * teachers: the link is usually opened by someone with no account yet.
 * Local rather than session storage, so it survives the App Store detour
 * and the first launch — a friend code adds a friend, nothing more.
 */
const KEY = 'femata_pending_friend'

export function holdPendingFriend(code: string): void {
  try { localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() })) } catch { /* private mode */ }
}

/** Reads it and clears it. Older than a week: forgotten. */
export function takePendingFriend(): string | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    localStorage.removeItem(KEY)
    const { code, at } = JSON.parse(raw) as { code: string; at: number }
    return Date.now() - at < 7 * 86_400_000 ? code : null
  } catch {
    return null
  }
}
