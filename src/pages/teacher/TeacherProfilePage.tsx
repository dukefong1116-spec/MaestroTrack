import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Camera } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useAuthStore } from '@/stores/authStore'
import { updateUserProfile } from '@/lib/firebase/teacher'
import Avatar from '@/components/profile/Avatar'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Select from '@/components/ui/Select'
import { INSTRUMENT_LIST, INSTRUMENT_THEMES } from '@/lib/utils/instruments'
import { Panel, Block, Legend, FactRow, SettingsScreen } from '@/components/ui/Panel'
import type { InstrumentType } from '@/types'
import DeleteAccount from '@/components/settings/DeleteAccount'

const schema = z.object({
  displayName: z.string().min(2, 'Your name is required'),
  studioName: z.string().min(2, 'A studio name is required'),
  // Optional here, unlike at signup: a teacher who joined before the
  // question existed can still save their name without answering it.
  instrument: z.union([z.enum(INSTRUMENT_LIST as [InstrumentType, ...InstrumentType[]]), z.literal('')]),
})
type FormData = z.infer<typeof schema>

/**
 * A teacher's own profile, shaped like a student's.
 *
 * Teachers had a bare name-and-studio form wedged into Settings while
 * students got a face and a screen of their own. Nothing about teaching
 * made that difference necessary — and a teacher's photo is the one a
 * student sees on an invitation, so it is worth setting.
 */
export default function TeacherProfilePage() {
  const { profile, user } = useAuth()
  const { setProfile } = useAuthStore()
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const { register, handleSubmit, reset, formState: { errors, isSubmitting, dirtyFields } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      displayName: profile?.displayName ?? '',
      studioName: profile?.studioName ?? '',
      instrument: (profile?.instrument as InstrumentType | undefined) ?? '',
    },
  })
  // Field by field, not the whole form at once: an unset instrument reads
  // as undefined before you touch the form and as '' after, which made the
  // form look changed when nothing was.
  const isDirty = Object.keys(dirtyFields).length > 0

  async function onSubmit(data: FormData) {
    if (!profile) return
    setSaving(true)
    setSaved(false)
    try {
      // An unanswered instrument is left off rather than saved as ''.
      const { instrument, ...rest } = data
      const patch = instrument ? { ...rest, instrument } : rest
      await updateUserProfile(profile.uid, patch)
      setProfile({ ...profile, ...patch })
      // What was saved is now the starting point: nothing left to save.
      reset(data)
      setSaved(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsScreen title="Profile & studio" back="/teacher/settings">
      <Panel>
        <Block first>
          <div className="flex flex-col items-center">
            {/* The photo is its own screen, as it is for a student: it
                involves a file picker and a crop, not a text field. */}
            <Link
              to="/teacher/settings/profile/photo"
              aria-label="Change your photo"
              className="relative transition-transform active:scale-95"
            >
              <Avatar
                src={profile?.avatar}
                name={profile?.displayName}
                instrument={profile?.instrument as InstrumentType | undefined}
                size={96}
              />
              <span
                className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full"
                style={{
                  background: 'var(--clay-accent)',
                  color: 'var(--clay-on-accent)',
                  boxShadow: 'var(--clay-raised)',
                }}
              >
                <Camera size={15} />
              </span>
            </Link>
            <p className="mt-3 text-[17px] font-bold" style={{ color: 'var(--clay-ink)' }}>
              {profile?.displayName || 'Your name'}
            </p>
            <p className="text-[13px]" style={{ color: 'var(--clay-dim)' }}>
              {profile?.studioName || 'Your studio'}
            </p>
          </div>
        </Block>

        <Block>
          <Legend title="Details" />
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input label="Your name" error={errors.displayName?.message} {...register('displayName')} />
            <Input
              label="Studio name"
              placeholder="Chen Music Studio"
              error={errors.studioName?.message}
              {...register('studioName')}
            />
            <Select
              label="Instrument you teach"
              options={INSTRUMENT_LIST.map((i) => ({ value: i, label: INSTRUMENT_THEMES[i].label }))}
              placeholder="Select an instrument"
              error={errors.instrument?.message}
              {...register('instrument')}
            />
            <Button type="submit" disabled={!isDirty && !saved} loading={isSubmitting || saving}>
              {saved && !saving ? 'Saved' : 'Save'}
            </Button>
          </form>
        </Block>

        <FactRow label="Email" value={user?.email ?? '—'} />
        <FactRow label="Role" value="Teacher" />
        <FactRow
          label="Member since"
          value={profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString() : '—'}
        />
      </Panel>
      <DeleteAccount teacher />
    </SettingsScreen>
  )
}
