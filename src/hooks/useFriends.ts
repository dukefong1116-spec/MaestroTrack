import { useEffect } from 'react'
import { useFriendsStore } from '@/stores/friendsStore'
import { getMyCode, getPrefs, redeemCode, subscribeFriendships, subscribeLastMessage, subscribeRequests } from '@/lib/firebase/friends'
import { takePendingFriend, holdPendingFriend } from '@/lib/utils/pendingFriend'
import { FRIENDS_ON } from '@/lib/friends/flag'

/**
 * Your friendships, live — one listener for the whole app (Today's duet
 * row, the Friends tab, the bell). Also follows an invite link opened
 * before signing up: once there is an account with a birth year, the held
 * code is redeemed.
 */
export function useFriends(uid: string | undefined, birthYear: number | undefined, friendCode?: string) {
  useEffect(() => {
    const { setFriendships, setPrefs, setRequests, reset } = useFriendsStore.getState()
    if (!uid || !FRIENDS_ON) { reset(); return }
    void getPrefs(uid).then(setPrefs).catch(() => {})
    const a = subscribeFriendships(uid, (list) => setFriendships(list.sort((x, y) => y.since.localeCompare(x.since))))
    const b = subscribeRequests(uid, setRequests)
    return () => { a(); b() }
  }, [uid])

  // Every student gets a Femata ID as soon as they have an account.
  useEffect(() => {
    if (uid && FRIENDS_ON && !friendCode) void getMyCode().catch(() => {})
  }, [uid, friendCode])

  // The newest message of each chat, for the bell.
  const pairs = useFriendsStore((s) => s.friendships.map((f) => f.id).sort().join(','))
  useEffect(() => {
    if (!uid || !FRIENDS_ON || !pairs) return
    const offs = pairs.split(',').map((p) => subscribeLastMessage(p, (m) => useFriendsStore.getState().setLastMessage(p, m)))
    return () => offs.forEach((off) => off())
  }, [uid, pairs])

  useEffect(() => {
    if (!uid || !FRIENDS_ON || !birthYear) return
    const code = takePendingFriend()
    if (!code) return
    redeemCode(code)
      .then((r) => useFriendsStore.getState().setJustAdded(r.friend.name))
      .catch((e) => { if (/birth year/.test(String(e?.message))) holdPendingFriend(code) })
  }, [uid, birthYear])
}
