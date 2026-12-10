import { useEffect } from 'react'
import { useFriendsStore } from '@/stores/friendsStore'
import { getPrefs, redeemCode, subscribeFriendships } from '@/lib/firebase/friends'
import { takePendingFriend, holdPendingFriend } from '@/lib/utils/pendingFriend'
import { FRIENDS_ON } from '@/lib/friends/flag'

/**
 * Your friendships, live — one listener for the whole app (Today's duet
 * row, the Friends tab, the bell). Also follows an invite link opened
 * before signing up: once there is an account with a birth year, the held
 * code is redeemed.
 */
export function useFriends(uid: string | undefined, birthYear: number | undefined) {
  useEffect(() => {
    const { setFriendships, setPrefs, reset } = useFriendsStore.getState()
    if (!uid || !FRIENDS_ON) { reset(); return }
    void getPrefs(uid).then(setPrefs).catch(() => {})
    return subscribeFriendships(uid, (list) => setFriendships(list.sort((a, b) => b.since.localeCompare(a.since))))
  }, [uid])

  useEffect(() => {
    if (!uid || !FRIENDS_ON || !birthYear) return
    const code = takePendingFriend()
    if (!code) return
    redeemCode(code)
      .then((r) => useFriendsStore.getState().setJustAdded(r.friend.name))
      .catch((e) => { if (/birth year/.test(String(e?.message))) holdPendingFriend(code) })
  }, [uid, birthYear])
}
