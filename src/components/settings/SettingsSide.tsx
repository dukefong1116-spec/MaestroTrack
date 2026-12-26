import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Bell, Palette, ShieldCheck, Tags, BookOpen, LifeBuoy, ChevronRight, GraduationCap, Users } from 'lucide-react'
import { FRIENDS_ON } from '@/lib/friends/flag'
import { useAuth } from '@/hooks/useAuth'
import { isChildEmail } from '@/lib/family/age'
import { usePrefs } from '@/hooks/usePrefs'
import { INSTRUMENT_THEMES } from '@/lib/utils/instruments'
import Avatar from '@/components/profile/Avatar'
import Banner from '@/components/profile/Banner'
import BannerSheet from '@/components/profile/BannerSheet'
import FeedbackRow from '@/components/settings/FeedbackRow'
import type { InstrumentType } from '@/types'

const group = 'overflow-hidden rounded-[14px]'
const groupStyle = { background: 'var(--clay-bg)' }

function Row({ to, icon, label, value }: { to: string; icon?: ReactNode; label: string; value?: string }) {
  return (
    <NavLink
      to={to}
      className="flex min-h-[48px] items-center gap-3 px-3.5 text-[15px]"
      style={({ isActive }) => (isActive
        ? { background: 'var(--clay-accent)', color: 'var(--clay-on-accent)', fontWeight: 600 }
        : { color: 'var(--clay-ink)', fontWeight: 500, borderBottom: '1px solid var(--clay-line)' })}
    >
      {icon && <span className="flex shrink-0 opacity-80">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {value && <span className="shrink-0 text-[13px] opacity-75">{value}</span>}
      <ChevronRight size={16} className="shrink-0 opacity-50" />
    </NavLink>
  )
}

function clock(t?: string) {
  const [h, m] = (t ?? '').split(':').map(Number)
  if (!Number.isFinite(h)) return ''
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`
}

/**
 * Settings on an iPad or computer: you, your settings and your studio in a
 * column beside the open page. Phones keep the list page instead.
 */
export default function SettingsSide({ teacher }: { teacher: boolean }) {
  const { profile, user } = useAuth()
  const { prefs } = usePrefs()
  const byId = isChildEmail(user?.email)
  const [banner, setBanner] = useState(false)
  const root = teacher ? '/teacher/settings' : '/student/settings'
  const instrument = profile?.instrument as InstrumentType | undefined
  const sub = teacher
    ? profile?.studioName || 'Teacher'
    : [instrument ? INSTRUMENT_THEMES[instrument]?.label : null, profile?.experienceLevel].filter(Boolean).join(' · ')
  const studio = profile?.studioName || (profile?.teacherName ? `${profile.teacherName}’s studio` : '')
  const remind = profile?.reminderEnabled && profile.reminderTime ? `Reminders at ${clock(profile.reminderTime)}` : undefined
  const since = profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '—'

  return (
    // Pinned, with a scroll of its own: the page beside it scrolls separately.
    <aside aria-label="Settings" className="no-scrollbar hidden flex-col gap-3.5 [&>*]:shrink-0 lg:sticky lg:top-0 lg:flex lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto lg:overscroll-contain lg:pb-4">
      <p className="text-[28px] font-bold leading-tight" style={{ color: 'var(--clay-ink)', fontFamily: 'var(--clay-font)' }}>Settings</p>

      <div className={group} style={groupStyle}>
        <Banner image={profile?.bannerImage} color={profile?.bannerColor} height={62} />
        <div className="relative -mt-7 flex flex-col gap-1 px-4 pb-3.5">
          <Link to={`${root}/profile`} className="self-start rounded-full" style={{ border: '3px solid var(--clay-bg)' }} aria-label="Edit profile">
            <Avatar src={profile?.avatar} name={profile?.displayName} instrument={instrument} size={56} />
          </Link>
          <NavLink to={`${root}/profile`} className="truncate text-[17px] font-bold"
            style={({ isActive }) => ({ color: isActive ? 'var(--clay-accent-ink)' : 'var(--clay-ink)' })}>
            {profile?.displayName || 'Your profile'}
          </NavLink>
          {sub && <p className="truncate text-[13px] capitalize" style={{ color: 'var(--clay-dim)' }}>{sub}</p>}
          <button type="button" onClick={() => setBanner(true)} className="mt-1 self-start text-[13px] font-semibold" style={{ color: 'var(--clay-accent-ink)' }}>
            Change profile background
          </button>
        </div>
      </div>

      <div className={group} style={groupStyle}>
        {teacher && <Row to={`${root}/lessons`} icon={<Tags size={18} />} label="Lessons and prices" />}
        <Row to={`${root}/notifications`} icon={<Bell size={18} />} label="Notifications" value={remind} />
        <Row to={`${root}/appearance`} icon={<Palette size={18} />} label="Appearance" value={prefs.theme[0].toUpperCase() + prefs.theme.slice(1)} />
        <Row to={`${root}/privacy`} icon={<ShieldCheck size={18} />} label="Privacy & Security" />
        {!teacher && FRIENDS_ON && !profile?.child && <Row to="/student/settings/friends" icon={<Users size={18} />} label="Friends" />}
      </div>

      <p className="mt-1 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--clay-dim)' }}>{teacher || profile?.child ? 'Help' : 'Your studio'}</p>
      <div className={group} style={groupStyle}>
        {!teacher && !profile?.child && (profile?.teacherId ? (
          <Link to="/student/studio" className="flex min-h-[52px] items-center gap-3 px-3.5" style={{ borderBottom: '1px solid var(--clay-line)' }}>
            <Avatar src={profile.teacherAvatar} name={profile.teacherName || studio} size={30} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold" style={{ color: 'var(--clay-ink)' }}>{studio || 'Your studio'}</span>
              {profile.teacherName && <span className="block truncate text-xs" style={{ color: 'var(--clay-dim)' }}>{profile.teacherName}</span>}
            </span>
            <ChevronRight size={16} className="shrink-0" style={{ color: 'var(--clay-faint)' }} />
          </Link>
        ) : (
          <Row to="/student/settings/join" icon={<GraduationCap size={18} />} label="Join a studio" />
        ))}
        <Row to={`${root}/guide`} icon={<BookOpen size={18} />} label="Guide" />
        <Row to={`${root}/about`} icon={<LifeBuoy size={18} />} label="Support & Legal" />
        {!profile?.child && <FeedbackRow />}
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1.5 px-1 text-[13px]">
        <dt style={{ color: 'var(--clay-dim)' }}>{byId ? 'Femata ID' : 'Email'}</dt><dd className="truncate" style={{ color: 'var(--clay-ink)' }}>{(byId ? profile?.friendCode : user?.email) ?? '—'}</dd>
        <dt style={{ color: 'var(--clay-dim)' }}>Role</dt><dd className="capitalize" style={{ color: 'var(--clay-ink)' }}>{profile?.role ?? '—'}</dd>
        <dt style={{ color: 'var(--clay-dim)' }}>Member since</dt><dd style={{ color: 'var(--clay-ink)' }}>{since}</dd>
      </dl>
      <BannerSheet open={banner} onClose={() => setBanner(false)} />
    </aside>
  )
}
