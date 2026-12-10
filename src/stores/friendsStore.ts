import { create } from 'zustand'
import type { FriendPrefs, Friendship } from '@/types'
import { DEFAULT_PREFS } from '@/lib/firebase/friends'

interface FriendsState {
  friendships: Friendship[]
  loaded: boolean
  prefs: FriendPrefs
  /** A friend just added by link, for a welcome on the Friends tab. */
  justAdded: string | null
  setFriendships: (list: Friendship[]) => void
  setPrefs: (p: FriendPrefs) => void
  setJustAdded: (name: string | null) => void
  reset: () => void
}

export const useFriendsStore = create<FriendsState>((set) => ({
  friendships: [],
  loaded: false,
  prefs: DEFAULT_PREFS,
  justAdded: null,
  setFriendships: (friendships) => set({ friendships, loaded: true }),
  setPrefs: (prefs) => set({ prefs }),
  setJustAdded: (justAdded) => set({ justAdded }),
  reset: () => set({ friendships: [], loaded: false, prefs: DEFAULT_PREFS, justAdded: null }),
}))
