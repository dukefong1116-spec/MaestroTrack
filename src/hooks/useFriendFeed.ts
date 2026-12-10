import { useEffect, useMemo, useState } from 'react'
import { subscribeCards } from '@/lib/firebase/friends'
import type { FriendCard } from '@/types'

/**
 * Each friend's last few saved sessions, newest first. One small query per
 * friend: the rules let you read a friend's cards, never a list of
 * everyone's, so there is no single query to ask.
 */
export function useFriendFeed(owners: string[], on = true): FriendCard[] {
  const [byOwner, setByOwner] = useState<Record<string, FriendCard[]>>({})
  const key = owners.slice().sort().join(',')
  useEffect(() => {
    if (!on || !key) { setByOwner({}); return }
    const subs = key.split(',').map((o) => subscribeCards(o, (cards) => setByOwner((m) => ({ ...m, [o]: cards }))))
    return () => subs.forEach((u) => u())
  }, [key, on])
  return useMemo(
    () => Object.values(byOwner).flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 40),
    [byOwner],
  )
}
