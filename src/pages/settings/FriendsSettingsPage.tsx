import { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import { Panel, ToggleRow, NavRow, SettingsScreen, FactRow } from '@/components/ui/Panel'
import Modal from '@/components/ui/Modal'
import InviteSheet from '@/components/friends/InviteSheet'
import { useAuthStore } from '@/stores/authStore'
import { useFriendsStore } from '@/stores/friendsStore'
import { savePrefs, unblockFriend } from '@/lib/firebase/friends'
import { FEED_ON, prettyCode } from '@/lib/friends/flag'
import type { FriendPrefs } from '@/types'

const hour = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' })

/** Settings → Friends: what friends see, nudges, quiet hours, your code, who's blocked. */
export default function FriendsSettingsPage() {
  const profile = useAuthStore((s) => s.profile)
  const { prefs, setPrefs } = useFriendsStore()
  const [inviting, setInviting] = useState(false)
  const [quiet, setQuiet] = useState(false)
  const [blocked, setBlocked] = useState<string[]>(profile?.blocked ?? [])
  useEffect(() => setBlocked(profile?.blocked ?? []), [profile?.blocked])
  if (!profile) return null

  const set = (patch: Partial<FriendPrefs>) => {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    void savePrefs(profile.uid, next).catch(() => setPrefs(prefs))
  }

  return (
    <SettingsScreen title="Friends" back="/student/settings">
      <Panel>
        {FEED_ON && <>
        <ToggleRow first label="Show my practice to friends" hint="Your saved sessions on their feed" checked={prefs.showPractice} onChange={(v) => set({ showPractice: v })} />
        <ToggleRow label="Show piece names" hint="Off: just minutes and categories" checked={prefs.showPieces} onChange={(v) => set({ showPieces: v })} />
        </>}
        <ToggleRow first={!FEED_ON} label="Let friends nudge me" hint="Never in quiet hours" checked={prefs.nudges} onChange={(v) => set({ nudges: v })} />
        <ToggleRow label="Friends can send me recordings" checked={prefs.takes} onChange={(v) => set({ takes: v })} />
      </Panel>
      <Panel>
        <NavRow first label="Quiet hours" value={`${hour(prefs.quiet.from)} – ${hour(prefs.quiet.to)}`} onClick={() => setQuiet(true)} />
        <NavRow label="My friend code" value={profile.friendCode ? prettyCode(profile.friendCode) : 'Make one'} onClick={() => setInviting(true)} />
        {blocked.length === 0 && <FactRow label="Blocked" value="None" />}
      </Panel>
      {blocked.length > 0 && (
        <Panel>
          {blocked.map((b, i) => (
            <div key={b} className="flex items-center justify-between px-5 py-3.5" style={i ? { borderTop: '1px solid var(--clay-line)' } : undefined}>
              <span className="text-[15px] font-semibold" style={{ color: 'var(--clay-ink)' }}>Someone you blocked</span>
              <button type="button" className="text-[13.5px] font-bold" style={{ color: 'var(--clay-accent-ink)' }} onClick={() => unblockFriend(b).then(() => setBlocked((l) => l.filter((x) => x !== b)))}>Unblock</button>
            </div>
          ))}
        </Panel>
      )}
      <div className="flex gap-3 rounded-[var(--clay-r-md)] px-4 py-3.5" style={{ background: 'var(--clay-bg)' }}>
        <span className="mt-0.5" style={{ color: 'var(--clay-dim)' }}><Lock size={16} /></span>
        <p className="text-[13px] leading-snug" style={{ color: 'var(--clay-dim)' }}>Friends join only with your link, QR code or friend code. Nobody can find you by searching, and your teacher can’t read your chats.</p>
      </div>
      <InviteSheet open={inviting} onClose={() => setInviting(false)} />
      <Modal open={quiet} onClose={() => setQuiet(false)} title="Quiet hours" size="sm">
        <p className="text-[14px]" style={{ color: 'var(--clay-dim)' }}>Friends can’t nudge you between these times.</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {(['from', 'to'] as const).map((k) => (
            <label key={k} className="text-[13px] font-semibold" style={{ color: 'var(--clay-dim)' }}>
              {k === 'from' ? 'From' : 'Until'}
              <select value={prefs.quiet[k]} onChange={(e) => set({ quiet: { ...prefs.quiet, [k]: Number(e.target.value) } })} className="mt-1 h-11 w-full rounded-xl px-3 text-[15px]" style={{ background: 'var(--clay-bg)', color: 'var(--clay-ink)' }}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hour(h)}</option>)}
              </select>
            </label>
          ))}
        </div>
      </Modal>
    </SettingsScreen>
  )
}
