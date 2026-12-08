import { useEffect, useState, type CSSProperties } from 'react'
import { Sun, Moon, Monitor, Zap, Vibrate, MessageCircle } from 'lucide-react'
import { femataTalks, setFemataTalks } from '@/lib/femata/talk'
import { useAuth } from '@/hooks/useAuth'
import { usePrefs } from '@/hooks/usePrefs'
import { SCALES, type ThemeChoice } from '@/lib/utils/prefs'
import { Panel, Block, Legend, ToggleRow, SettingsScreen } from '@/components/ui/Panel'
import { haptic, setHapticsEnabled } from '@/lib/haptics'

const THEMES: { id: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
]

// Fixed colours on purpose: each card shows that theme, whatever the app is in now.
const PREVIEW: Record<ThemeChoice, { bg: string; ink: string; card: string }> = {
  light: { bg: '#F2F6FA', ink: '#000', card: '#fff' },
  dark: { bg: '#000', ink: '#F0ECF8', card: '#212124' },
  system: { bg: 'linear-gradient(90deg,#F2F6FA 50%,#000 50%)', ink: '#787EA1', card: 'linear-gradient(90deg,#fff 50%,#212124 50%)' },
}

export default function AppearancePage() {
  const { profile } = useAuth()
  const { prefs, set } = usePrefs()
  // A change the database would not take: said plainly, not silently undone.
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const on = () => setFailed(true)
    window.addEventListener('femata:prefs-failed', on)
    return () => window.removeEventListener('femata:prefs-failed', on)
  }, [])
  const back = profile?.role === 'teacher' ? '/teacher/settings' : '/student/settings'
  const [talks, setTalks] = useState(femataTalks)

  return (
    <SettingsScreen title="Appearance" back={back}>
      {failed && (
        <p className="mb-3 rounded-xl px-4 py-3 text-sm" style={{ background: 'var(--clay-accent-soft)', color: 'var(--clay-danger)' }}>
          That change didn't save. Check your connection and try again.
        </p>
      )}
      <Panel>
        <Block first>
          <Legend title="Theme" hint="System follows whatever your phone or computer is set to." />
          {/* iPad and computer: a little picture of each theme. */}
          <div className="hidden grid-cols-3 gap-3 lg:grid">
            {THEMES.map(({ id, label }) => {
              const on = prefs.theme === id
              const p = PREVIEW[id]
              return (
                <button key={id} type="button" aria-pressed={on} onClick={() => void set({ theme: id })}
                  className="flex flex-col gap-2 rounded-[14px] p-2.5 transition-transform active:scale-[.98]"
                  style={{ border: `2px solid ${on ? 'var(--clay-accent)' : 'var(--clay-line)'}`, background: 'var(--clay-surface)' }}>
                  <span aria-hidden="true" className="flex h-[92px] flex-col gap-1.5 overflow-hidden rounded-[10px] p-2.5 xl:h-[110px]" style={{ background: p.bg }}>
                    <span className="h-2.5 w-[55%] rounded-full" style={{ background: p.ink }} />
                    <span className="flex-1 rounded-lg" style={{ background: p.card }} />
                    <span className="h-3.5 rounded-full" style={{ background: '#4BB6EC' }} />
                  </span>
                  <span className="flex items-center justify-center gap-2 text-sm font-semibold" style={{ color: 'var(--clay-ink)' }}>
                    <span className="h-[18px] w-[18px] rounded-full" style={{ border: `2px solid ${on ? 'var(--clay-accent)' : 'var(--clay-line)'}`, background: on ? 'var(--clay-accent)' : 'transparent' }} />
                    {label}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="grid grid-cols-3 gap-2 lg:hidden">
            {THEMES.map(({ id, label, icon: Icon }) => {
              const on = prefs.theme === id
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => void set({ theme: id })}
                  className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-[var(--clay-r-sm)] transition-transform active:scale-95"
                  style={{
                    background: on ? 'var(--clay-accent)' : 'var(--clay-bg)',
                    color: on ? 'var(--clay-on-accent)' : 'var(--clay-dim)',
                    boxShadow: on ? 'var(--clay-accent-shadow)' : 'none',
                  }}
                >
                  <Icon size={20} />
                  <span className="text-xs font-semibold">{label}</span>
                </button>
              )
            })}
          </div>
        </Block>

        <Block>
          <Legend title="Display size" hint="Scales the page. The navigation stays the size a thumb expects." />
          <div className="hidden items-center gap-3.5 lg:flex">
            <span className="text-[13px] font-semibold" style={{ color: 'var(--clay-ink)' }} aria-hidden="true">A</span>
            <input type="range" min={0} max={SCALES.length - 1} step={1} aria-label="Display size"
              aria-valuetext={prefs.displayScale === 100 ? 'Default' : `${prefs.displayScale}%`}
              value={Math.max(0, (SCALES as readonly number[]).indexOf(prefs.displayScale))}
              onChange={(e) => void set({ displayScale: SCALES[Number(e.target.value)] })}
              className="clay-range flex-1"
              style={{ '--p': `${(Math.max(0, (SCALES as readonly number[]).indexOf(prefs.displayScale)) / (SCALES.length - 1)) * 100}%` } as CSSProperties} />
            <span className="text-[20px] font-semibold" style={{ color: 'var(--clay-ink)' }} aria-hidden="true">A</span>
            <span className="w-16 text-right text-[13px] font-semibold" style={{ color: 'var(--clay-accent-ink)' }}>{prefs.displayScale === 100 ? 'Default' : `${prefs.displayScale}%`}</span>
          </div>
          <div className="grid grid-cols-4 gap-2 lg:hidden">
            {SCALES.map((s) => {
              const on = prefs.displayScale === s
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() => void set({ displayScale: s })}
                  className="min-h-[52px] rounded-[var(--clay-r-sm)] font-semibold transition-transform active:scale-95"
                  style={{
                    background: on ? 'var(--clay-accent)' : 'var(--clay-bg)',
                    color: on ? 'var(--clay-on-accent)' : 'var(--clay-dim)',
                    boxShadow: on ? 'var(--clay-accent-shadow)' : 'none',
                    fontSize: 11 + (s - 90) * 0.12,
                  }}
                >
                  {s === 100 ? 'Default' : `${s}%`}
                </button>
              )
            })}
          </div>
        </Block>
        <ToggleRow
          icon={<Zap size={19} />}
          label="Reduce motion"
          hint="Turns off the celebrations and the sliding. Already on if your device asks for it."
          checked={prefs.reduceMotion}
          onChange={(next) => void set({ reduceMotion: next })}
        />
        <ToggleRow
          icon={<Vibrate size={19} />}
          label="Haptics"
          hint="Little taps and rumbles when your streak lights, a session finishes, or you pat Femata."
          checked={prefs.haptics}
          onChange={(next) => {
            void set({ haptics: next })
            // Felt as it switches on, so you know what you turned on.
            if (next) { setHapticsEnabled(true); haptic('success') }
          }}
        />
        <ToggleRow
          icon={<MessageCircle size={19} />}
          label="Femata talks"
          hint="Femata says something when you tap it, after a session, and when your studio has news."
          checked={talks}
          onChange={(next) => { setFemataTalks(next); setTalks(next) }}
        />
      </Panel>
    </SettingsScreen>
  )
}
