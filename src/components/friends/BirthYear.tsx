import { useState } from 'react'
import Femata from '@/components/femata/Femata'
import { useAuthStore } from '@/stores/authStore'
import { updateUserProfile } from '@/lib/firebase/teacher'
import { BigButton, dim, ink } from './bits'

/**
 * Birth year, for accounts made before sign-up asked for it. New accounts
 * give it while signing up, so they never see this.
 */
export default function BirthYear({ compact = false }: { compact?: boolean }) {
  const profile = useAuthStore((s) => s.profile)
  const [year, setYear] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const thisYear = new Date().getFullYear()

  async function save() {
    const y = Number(year)
    if (!profile || !y) return
    setBusy(true)
    try {
      await updateUserProfile(profile.uid, { birthYear: y })
      useAuthStore.getState().setProfile({ ...profile, birthYear: y })
    } catch { setError('That didn’t save. Try again.') }
    setBusy(false)
  }

  return (
    <div className="flex flex-col items-center text-center">
      {!compact && <Femata mood="thinking" size={68} />}
      <p className="mt-1 text-[15px] font-bold" style={{ color: ink }}>One thing first: what year were you born?</p>
      <p className="mt-1 text-[13px]" style={{ color: dim }}>Under 13s chat with stickers and quick replies. Nobody sees it.</p>
      <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year you were born"
        className="mt-3 h-12 w-full rounded-[var(--clay-r-md)] px-4 text-[16px]" style={{ background: 'var(--clay-bg)', color: ink }}>
        <option value="">Choose a year</option>
        {Array.from({ length: 95 }, (_, i) => thisYear - 4 - i).map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
      <div className="mt-3 w-full"><BigButton onClick={save} disabled={!year || busy}>Save</BigButton></div>
      {error && <p className="mt-2 text-[13px]" style={{ color: 'var(--clay-danger-fg, #c0392b)' }}>{error}</p>}
    </div>
  )
}
