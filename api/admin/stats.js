/**
 * POST /api/admin/stats — the owner's overview of who uses Femata.
 *
 * Read with the server's admin access, so no security rule had to open up:
 * students' data stays readable only by them and their teachers. Only the
 * accounts whose email is in ADMIN_EMAILS (Vercel env, comma-separated)
 * get an answer; everyone else gets 403. Under the emulator, with no
 * ADMIN_EMAILS set, any signed-in test account may look.
 */
import { handler, callerUid, HttpError, db, adminAuth, usingEmulator } from '../_lib/admin.js'

const DAY = 86_400_000
const WEEKS = 8

const iso = (ms) => new Date(ms).toISOString().slice(0, 10)
/** Monday of the week a date falls in, yyyy-MM-dd. */
function weekOf(ms) {
  const d = new Date(ms)
  const day = (d.getUTCDay() + 6) % 7
  return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day))
}

export default handler(async (req) => {
  const uid = await callerUid(req)
  const allowed = (process.env.ADMIN_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
  const me = await adminAuth().getUser(uid)
  const ok = allowed.length ? allowed.includes((me.email ?? '').toLowerCase()) : usingEmulator
  if (!ok) throw new HttpError(403, 'This page is only for the owner.')

  const now = Date.now()
  const since = iso(now - WEEKS * 7 * DAY)

  // Everyone with an account (sign-in records), and their profiles.
  const accounts = []
  let page
  do {
    const r = await adminAuth().listUsers(1000, page)
    accounts.push(...r.users)
    page = r.pageToken
  } while (page)
  const profiles = new Map()
  for (const d of (await db().collection('users').select('role', 'displayName', 'instrument', 'instrumentName', 'teacherId').get()).docs) {
    profiles.set(d.id, d.data())
  }

  // Practice over the last eight weeks; recordings, all time and recent.
  const sessions = (await db().collection('practiceSessions').where('date', '>=', since)
    .select('userId', 'date', 'durationMinutes').get()).docs.map((d) => d.data())
  const recordingsTotal = (await db().collection('recordings').count().get()).data().count
  const recent = (await db().collection('recordings').where('date', '>=', since).select('userId', 'date').get()).docs.map((d) => d.data())

  // Weekly series, oldest first.
  const weeks = Array.from({ length: WEEKS }, (_, i) => weekOf(now - (WEEKS - 1 - i) * 7 * DAY))
  const series = new Map(weeks.map((w) => [w, { week: w, signups: 0, practisers: new Set(), sessions: 0, minutes: 0, recordings: 0 }]))
  for (const a of accounts) {
    const w = series.get(weekOf(Date.parse(a.metadata.creationTime)))
    if (w) w.signups++
  }
  const perUser = new Map()
  for (const s of sessions) {
    const w = series.get(weekOf(Date.parse(s.date)))
    if (w) { w.sessions++; w.minutes += s.durationMinutes || 0; w.practisers.add(s.userId) }
    const u = perUser.get(s.userId) ?? { sessions: 0, minutes: 0, last: '' }
    u.sessions++
    u.minutes += s.durationMinutes || 0
    if (s.date > u.last) u.last = s.date
    perUser.set(s.userId, u)
  }
  for (const r of recent) { const w = series.get(weekOf(Date.parse(r.date))); if (w) w.recordings++ }

  const lastSeen = (a) => Math.max(Date.parse(a.metadata.lastRefreshTime ?? '') || 0, Date.parse(a.metadata.lastSignInTime ?? '') || 0)
  const activeIn = (days) => accounts.filter((a) => now - lastSeen(a) < days * DAY).length
  const practisedIn = (days) => new Set(sessions.filter((s) => now - Date.parse(s.date) < days * DAY).map((s) => s.userId)).size

  const roles = { student: 0, teacher: 0, unknown: 0 }
  const providers = {}
  const instruments = {}
  for (const a of accounts) {
    const p = profiles.get(a.uid)
    const role = p?.role === 'teacher' ? 'teacher' : p?.role === 'student' ? 'student' : 'unknown'
    roles[role]++
    for (const pr of a.providerData.length ? a.providerData : [{ providerId: 'password' }]) {
      const name = { password: 'Email', 'google.com': 'Google', 'apple.com': 'Apple' }[pr.providerId] ?? pr.providerId
      providers[name] = (providers[name] ?? 0) + 1
    }
    const inst = p?.instrumentName || p?.instrument
    if (inst && role === 'student') instruments[inst] = (instruments[inst] ?? 0) + 1
  }

  const people = accounts
    .map((a) => {
      const p = profiles.get(a.uid)
      const u = perUser.get(a.uid)
      return {
        name: p?.displayName || a.displayName || '(no profile yet)',
        email: a.email ?? '',
        role: p?.role ?? 'unknown',
        instrument: p?.instrumentName || p?.instrument || '',
        joined: a.metadata.creationTime ? iso(Date.parse(a.metadata.creationTime)) : '',
        lastSeen: lastSeen(a) ? iso(lastSeen(a)) : '',
        sessions8w: u?.sessions ?? 0,
        minutes8w: u?.minutes ?? 0,
        lastPractice: u?.last ? u.last.slice(0, 10) : '',
      }
    })
    .sort((a, b) => (b.lastSeen > a.lastSeen ? 1 : b.lastSeen < a.lastSeen ? -1 : 0))

  return {
    at: new Date(now).toISOString(),
    totals: {
      accounts: accounts.length, ...roles,
      active7: activeIn(7), active30: activeIn(30),
      practised7: practisedIn(7), practised30: practisedIn(30),
      recordings: recordingsTotal,
    },
    weeks: [...series.values()].map((w) => ({ ...w, practisers: w.practisers.size })),
    providers, instruments, people,
  }
})
