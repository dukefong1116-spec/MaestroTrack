import { create } from 'zustand'
import type { FriendMessage, FriendPrefs, FriendRequest, Friendship } from '@/types'
import { DEFAULT_PREFS } from '@/lib/firebase/friends'

interface FriendsState {
  friendships: Friendship[]
  loaded: boolean
  prefs: FriendPrefs
  /** A friend just added by link, for a welcome on the Friends tab. */
  justAdded: string | null
  /** Friend requests sent to you, and the ones you've sent. */
  incoming: FriendRequest[]
  outgoing: FriendRequest[]
  /** The newest message of each chat, by pair. */
  lastMessages: Record<string, FriendMessage | null>
  setRequests: (incoming: FriendRequest[], outgoing: FriendRequest[]) => void
  setLastMessage: (pair: string, m: FriendMessage | null) => void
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
  incoming: [],
  outgoing: [],
  lastMessages: {},
  setRequests: (incoming, outgoing) => set({ incoming, outgoing }),
  setLastMessage: (pair, m) => set((st) => ({ lastMessages: { ...st.lastMessages, [pair]: m } })),
  setFriendships: (friendships) => set({ friendships, loaded: true }),
  setPrefs: (prefs) => set({ prefs }),
  setJustAdded: (justAdded) => set({ justAdded }),
  reset: () => set({ friendships: [], loaded: false, prefs: DEFAULT_PREFS, justAdded: null, incoming: [], outgoing: [], lastMessages: {} }),
}))
