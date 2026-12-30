import { useState, type ReactNode } from 'react'
import { Ask, BigButton as StageButton, STAGE } from '@/components/onboarding/stage'
import { useAuthStore } from '@/stores/authStore'
import { chooseId } from '@/lib/firebase/friends'
import { ID_MAX, cleanId, idProblem } from '@/lib/friends/ids'
import { BigButton, ink } from './bits'
import { tidyWhenPicked } from '@/lib/utils/typing'

/** The typing, checking and saving of a Femata ID, for both places it's chosen. */
function useChooseId(onDone: (id: string) => void, pick?: (id: string) => void, initial = '') {
  const [id, setId] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    const problem = idProblem(cleanId(id))
    if (problem) { setError(problem); return }
    if (pick) { pick(cleanId(id)); onDone(cleanId(id)); return }
    setBusy(true); setError('')
    try {
      const { code } = await chooseId(cleanId(id))
      const { profile, setProfile } = useAuthStore.getState()
      if (profile) setProfile({ ...profile, friendCode: code })
      onDone(code)
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  const field = {
    value: id, ...tidyWhenPicked((v) => v.replace(/\s/g, ''), (v) => { setId(v); setError('') }),
    placeholder: 'mia_plays', maxLength: ID_MAX, autoCapitalize: 'none', autoCorrect: 'off', autoComplete: 'off', spellCheck: false, 'aria-label': 'Your Femata ID',
  }
  return { busy, error, save, field, ready: cleanId(id).length >= 4 }
}

/**
 * Sign-up: pick your ID, right after the account is made. Under 13 it
 * comes before (pick only takes it down) and can't be left for later:
 * it is what they sign in with.
 */
export function IdStep({ onDone, pick, initial, problem }: { onDone: () => void; pick?: (id: string) => void; initial?: string; problem?: string }) {
  const { busy, error: mine, save, field, ready } = useChooseId(onDone, pick, initial)
  const error = mine || problem
  return (
    <form className="flex flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (ready && !busy) void save() }}>
      <Ask mood="wink">{pick ? 'Pick your Femata ID. You’ll sign in with it.' : 'Pick your Femata ID. Friends use it to add you.'}</Ask>
      {/* No autofocus: it drags the screen sideways while it slides in. */}
      <input {...field} className="w-full rounded-[16px] px-4 py-3.5 text-[18px] font-extrabold outline-none placeholder:font-bold"
        style={{ background: 'rgba(14,22,38,.55)', border: `2px solid ${ready ? STAGE.sky : STAGE.ink3}`, color: STAGE.cream }} />
      <p className="mt-2 text-[13px] font-semibold" style={{ color: error ? '#FF8FA3' : STAGE.muted }}>{error || 'You can’t change it later. Don’t use your full name.'}</p>
      <div className="mt-auto flex flex-col gap-1 pt-4">
        <StageButton type="submit" disabled={!ready || busy}>{busy ? 'SAVING…' : 'CONTINUE'}</StageButton>
        {!pick && <StageButton kind="ghost" onClick={onDone}>LATER</StageButton>}
      </div>
    </form>
  )
}

/** In the invite sheet, for anyone who hasn't chosen one yet. */
export default function ChooseId({ onDone, cancel }: { onDone: (id: string) => void; cancel: ReactNode }) {
  const { busy, error, save, field, ready } = useChooseId(onDone)
  return (
    <form className="w-full" onSubmit={(e) => { e.preventDefault(); if (ready && !busy) void save() }}>
      <input autoFocus {...field} className="h-12 w-full rounded-[var(--clay-r-md)] px-4 text-center text-[18px] font-semibold outline-none" style={{ background: 'var(--clay-bg)', color: ink }} />
      <p className="mt-2 text-center text-[13px]" style={{ color: error ? 'var(--clay-danger-fg, #c0392b)' : 'var(--clay-dim)' }}>{error || 'You can’t change it later. Don’t use your full name.'}</p>
      <div className="mt-3"><BigButton onClick={save} disabled={!ready || busy}>Save my ID</BigButton></div>
      {cancel}
    </form>
  )
}
