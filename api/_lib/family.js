/**
 * Under-13s, server side: a parent's yes, the child's account, the
 * parent's page, and the 13th birthday (COPPA, "email plus").
 *
 *   childRequests/{sha(token)}  a child asked; the parent hasn't answered,
 *                               or has and the account isn't made yet
 *   childAccounts/{uid}         the parent's email and the birthday, kept
 *                               apart from the profile
 *   parentLinks/{sha(token)}    an hour's access to the parent page
 *   familyLimits/{key}          how many emails were asked for
 *
 * All closed to everyone by the rules' catch-all: only this server reads
 * them. Tokens are random and kept only as hashes.
 *
 * Consent by email is only good enough while nothing about the child
 * reaches anyone else, so a child's account is `child: 'approved'` on the
 * profile (frozen by the rules) and has no friends, league, teacher or
 * share links. Nothing at all is kept about a child before the parent's
 * yes except the birthday and the parent's email, and both go after
 * KEEP_REQUEST days without one.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { FieldValue } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { app, db, adminAuth, usingEmulator, HttpError } from './admin.js'
import { sendMail } from './mail.js'
import { sendToUser } from './push.js'
import { cleanId, idProblem } from '../../src/lib/friends/ids.js'
import { ageOn, childEmail, isBirthday, isChildEmail, isUnder13, turns13 } from '../../src/lib/family/age.js'

const HOUR = 3_600_000
const DAY = 24 * HOUR
export const KEEP_REQUEST = 14
export const KEEP_STOPPED = 30
const LINK_TTL = HOUR
/** The second email, "plus": a while after the yes, so a yes that wasn't the parent's gets noticed. */
const CONFIRM_AFTER = 12 * HOUR

const sha = (s) => createHash('sha256').update(String(s)).digest('hex')
const newToken = () => randomBytes(24).toString('hex')
const iso = (ms) => new Date(ms).toISOString()
/** Today where the day comes last in the US (Hawaii): nobody turns 13 early. */
const lateToday = (nowMs) => iso(nowMs - 10 * HOUR).slice(0, 10)

const requests = () => db().collection('childRequests')
const accounts = () => db().collection('childAccounts')

function address(raw) {
  const a = String(raw ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a) || a.length > 254 || isChildEmail(a)) throw new HttpError(400, 'That email address doesn’t look right.')
  return a
}

/** At most `max` in `ms` for this key. */
async function limit(key, max, ms, nowMs) {
  const ref = db().doc(`familyLimits/${key}`)
  await db().runTransaction(async (tx) => {
    const at = ((await tx.get(ref)).data()?.at ?? []).filter((t) => nowMs - t < ms)
    if (at.length >= max) throw new HttpError(429, 'That’s a lot of emails. Try again later.')
    tx.set(ref, { at: [...at, nowMs], last: nowMs })
  })
}

/* ── emails ────────────────────────────────────────────────────────── */

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

function mail(to, subject, lines, button) {
  if (usingEmulator) return Promise.resolve()
  return sendMail({
    to,
    subject,
    text: [...lines, ...(button ? [`${button.label}: ${button.url}`] : []), 'Questions? Reply to this email.'].join('\n\n'),
    replyTo: 'help@femataus.com',
    html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:460px;margin:0 auto;padding:32px 24px;color:#0E1626">
<img src="https://app.femataus.com/apple-touch-icon.png" width="56" height="56" alt="Femata" style="border-radius:14px">
<h1 style="font-size:22px;margin:20px 0 12px">${esc(subject)}</h1>
${lines.map((l) => `<p style="font-size:15px;line-height:1.5;color:#3b465e;margin:0 0 14px">${esc(l)}</p>`).join('\n')}
${button ? `<p style="margin:22px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#1F8FD1;color:#fff;text-decoration:none;font-weight:700;font-size:16px;border-radius:12px;padding:14px 22px">${esc(button.label)}</a></p>` : ''}
<p style="font-size:13px;color:#8a93a8;margin:24px 0 0">Questions? Reply to this email. <a href="https://femataus.com/privacy" style="color:#8a93a8">Privacy Notice</a></p>
</div>`,
  })
}

const WHAT = 'With your approval we keep their first name, instrument, practice log and goals, notes, recordings and pictures they add, and basic device details that make the app work. Nobody else sees any of it: no friends, league, teacher or share links until they turn 13.'

const mailApprove = (to, url) => mail(to, 'Your child wants to use Femata', [
  'Femata is a music practice app. Someone under 13 gave us this email as their parent’s, only so we could ask you. They can’t use Femata, and we collect nothing more about them, unless you approve.',
  WHAT,
  `If you don’t approve within ${KEEP_REQUEST} days, we delete your email and their birthday. If this isn’t your child, you can ignore this or say so on the page.`,
], { label: 'Review and approve', url })

const mailConfirm = (to, name, url) => mail(to, `You approved Femata for ${name}`, [
  `You said yes to ${name} using Femata. If that wasn’t you, or you’ve changed your mind, you can stop it any time on your parent page.`,
  WHAT,
  'There you can also see or download what we keep, set a new password, and delete the account. Your access ends when they turn 13.',
], { label: 'Open the parent page', url })

const mailReady = (to, name, id, url) => mail(to, `${name}’s Femata account is ready`, [
  `${name} signs in with the Femata ID ${id} and the password they chose.`,
  'Your parent page shows what we keep. You can download it, set a new password, stop your approval or delete the account.',
  'This link works for an hour. After that, the same page emails you a new one.',
], { label: 'Open the parent page', url })

const mailLink = (to, url) => mail(to, 'Your Femata parent page', [
  'Here is your link. It works for an hour. If you didn’t ask for it, you can ignore this email.',
], { label: 'Open the parent page', url })

const mailGrown = (to, name) => mail(to, `${name} is 13 now`, [
  `Happy birthday to ${name}! Their Femata account is their own from today, so your parent page has closed and we’ve deleted your email address.`,
  'They can now add friends, join the weekly league, connect with a teacher and share their practice.',
])

/* ── the child asks ────────────────────────────────────────────────── */

const approveUrl = (site, t) => `${site}/parent#approve=${t}`

/** A birthday under 13 and a parent's email: the parent is asked. */
export async function ask({ birthday, email }, { ip = '', site, nowMs = Date.now() }) {
  if (!isBirthday(birthday, iso(nowMs + DAY).slice(0, 10)) || !isUnder13(birthday, lateToday(nowMs))) throw new HttpError(400, 'Check your birthday and try again.')
  const to = address(email)
  await limit(`ip_${sha(ip)}`, 10, HOUR, nowMs)
  await limit(`to_${sha(to)}`, 4, DAY, nowMs)
  const token = newToken()
  const approve = newToken()
  const ref = requests().doc(sha(token))
  await ref.set({ parentEmail: to, birthday, status: 'waiting', approve: sha(approve), createdAt: nowMs })
  try { await mailApprove(to, approveUrl(site, approve)) } catch (e) { await ref.delete(); throw e }
  return { token, ...(usingEmulator ? { devLink: approveUrl(site, approve) } : {}) }
}

async function requestOf(token) {
  const ref = requests().doc(sha(token))
  const d = (await ref.get()).data()
  return { ref, d }
}

/** What the waiting screen asks every few seconds. */
export async function status({ token }) {
  return { status: (await requestOf(token)).d?.status ?? 'gone' }
}

/** Another email, to the same parent or a corrected address. The last link stops working. */
export async function resend({ token, email }, { ip = '', site, nowMs = Date.now() }) {
  const { ref, d } = await requestOf(token)
  if (!d) throw new HttpError(404, 'Start again.')
  if (d.status !== 'waiting') return { status: d.status }
  const to = email ? address(email) : d.parentEmail
  await limit(`ip_${sha(ip)}`, 10, HOUR, nowMs)
  await limit(`to_${sha(to)}`, 4, DAY, nowMs)
  const approve = newToken()
  await ref.update({ parentEmail: to, approve: sha(approve) })
  await mailApprove(to, approveUrl(site, approve))
  return { status: 'waiting', ...(usingEmulator ? { devLink: approveUrl(site, approve) } : {}) }
}

/* ── the parent answers ────────────────────────────────────────────── */

async function asked(approve) {
  const snap = await requests().where('approve', '==', sha(approve)).limit(1).get()
  if (snap.empty) throw new HttpError(404, 'This link has expired. Ask your child to send a new one.')
  return snap.docs[0]
}

/** What the approval page shows: their age, nothing more. Opening it approves nothing. */
export async function peek({ approve }, { nowMs = Date.now() } = {}) {
  const d = (await asked(approve)).data()
  return { status: d.status, age: ageOn(d.birthday, lateToday(nowMs)) }
}

export async function approve({ approve: token, adult }, { nowMs = Date.now() } = {}) {
  if (adult !== true) throw new HttpError(400, 'Tick the box to say you’re their parent or guardian.')
  const doc = await asked(token)
  if (doc.data().status === 'waiting') await doc.ref.update({ status: 'approved', approvedAt: nowMs })
  return { status: 'approved' }
}

/** Not my child, or no: everything about the request goes at once. */
export async function decline({ approve: token }) {
  const doc = await asked(token)
  if (doc.data().status !== 'waiting') throw new HttpError(400, 'You already approved this. Use the parent page to stop it.')
  await doc.ref.delete()
  return { declined: true }
}

/* ── the child's account ───────────────────────────────────────────── */

const LEVELS = ['beginner', 'intermediate', 'advanced', 'professional']
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const between = (v, lo, hi, or) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : or)

function goodPassword(p) {
  if (typeof p !== 'string' || p.length < 8 || p.length > 128) throw new HttpError(400, 'Use a password of 8 characters or more.')
  return p
}

/** After the yes: the account, from the setup's answers. */
export async function create({ token, id: rawId, password, name, answers = {} }, { site, nowMs = Date.now() } = {}) {
  const id = cleanId(rawId)
  const problem = idProblem(id)
  if (problem) throw new HttpError(400, problem)
  goodPassword(password)
  const displayName = text(name, 40)
  if (displayName.length < 2) throw new HttpError(400, 'Add your name first.')
  const weekly = between(answers.weeklyGoalMinutes, 30, 3000, 300)
  const instruments = (Array.isArray(answers.instruments) ? answers.instruments : []).map((i) => text(i, 40)).filter(Boolean).slice(0, 12)
  const profile = {
    email: '',
    role: 'student',
    displayName,
    friendCode: id,
    child: 'approved',
    legalAcceptance: { termsVersion: 'prelaunch-2026-11-24', privacyVersion: 'prelaunch-2026-12-28', acceptedAt: iso(nowMs), by: 'parent' },
    instrument: /^[a-z-]{2,30}$/.test(answers.instrument ?? '') ? answers.instrument : 'other',
    ...(text(answers.instrumentName, 40) ? { instrumentName: text(answers.instrumentName, 40) } : {}),
    instruments,
    experienceLevel: LEVELS.includes(answers.experienceLevel) ? answers.experienceLevel : 'beginner',
    practiceDaysPerWeek: between(answers.practiceDaysPerWeek, 0, 7, 5),
    weeklyGoalMinutes: weekly,
    dailyGoalMinutes: between(answers.dailyGoalMinutes, 5, 480, Math.round(weekly / 7)),
    monthlyGoalMinutes: weekly * 4,
    reminderEnabled: false,
    theme: 'light',
    createdAt: iso(nowMs),
    updatedAt: iso(nowMs),
    onboarding: { tour: 'welcome' },
  }

  const uid = db().collection('users').doc().id
  const { ref } = await requestOf(token)
  const codeRef = db().doc(`friendCodes/${id.toUpperCase()}`)
  // The request is spent and the ID taken in one go, so a double tap
  // can't make two accounts, nor two children one ID.
  const asked = await db().runTransaction(async (tx) => {
    const [r, taken] = await Promise.all([tx.get(ref), tx.get(codeRef)])
    const d = r.data()
    if (d?.status !== 'approved') throw new HttpError(403, 'Your parent hasn’t said yes yet.')
    if (taken.exists) throw new HttpError(409, 'That one is taken. Try another.')
    const t13 = turns13(d.birthday)
    tx.set(codeRef, { uid, chosen: true, createdAt: iso(nowMs) })
    tx.set(db().doc(`users/${uid}`), { ...profile, turns13: t13 })
    tx.set(accounts().doc(uid), {
      parentEmail: d.parentEmail, birthday: d.birthday, turns13: t13, status: 'approved',
      approvedAt: d.approvedAt, confirmAfter: d.approvedAt + CONFIRM_AFTER, createdAt: nowMs,
    })
    tx.delete(ref)
    return d
  })
  try {
    await adminAuth().createUser({ uid, email: childEmail(id), emailVerified: true, password, displayName })
  } catch (e) {
    const undo = db().batch()
    undo.delete(codeRef).delete(db().doc(`users/${uid}`)).delete(accounts().doc(uid)).set(ref, asked)
    await undo.commit()
    if (e?.code === 'auth/email-already-exists') throw new HttpError(409, 'That one is taken. Try another.')
    throw e
  }
  const login = await adminAuth().createCustomToken(uid)
  // The account stands even if this email doesn't go: the parent can ask for a link at /parent.
  const url = await openLink(asked.parentEmail, site, nowMs)
    .then(async (u) => { await mailReady(asked.parentEmail, displayName, id, u); return u })
    .catch((e) => console.error('[family] mail', e))
  return { login, ...(usingEmulator ? { devLink: url } : {}) }
}

/* ── the parent page ───────────────────────────────────────────────── */

const parentUrl = (site, t) => `${site}/parent#in=${t}`

/** An hour's way in to the parent page, for this email address. */
async function openLink(email, site, nowMs) {
  const t = newToken()
  await db().doc(`parentLinks/${sha(t)}`).set({ email, expires: nowMs + LINK_TTL })
  return parentUrl(site, t)
}

/** Emails a parent their page. The answer is the same whether or not we know them. */
export async function link({ email }, { ip = '', site, nowMs = Date.now() }) {
  const to = address(email)
  await limit(`ip_${sha(ip)}`, 10, HOUR, nowMs)
  await limit(`to_${sha(to)}`, 4, DAY, nowMs)
  if ((await accounts().where('parentEmail', '==', to).limit(1).get()).empty) return { sent: true }
  const url = await openLink(to, site, nowMs)
  await mailLink(to, url)
  return { sent: true, ...(usingEmulator ? { devLink: url } : {}) }
}

async function parentOf(token, nowMs) {
  const d = (await db().doc(`parentLinks/${sha(token)}`).get()).data()
  if (!d || d.expires < nowMs) throw new HttpError(401, 'This link has expired. Ask for a new one.')
  return d.email
}

/** One of this parent's children, or nothing. */
async function childOf(token, uid, nowMs) {
  const email = await parentOf(token, nowMs)
  if (!/^[\w-]{1,128}$/.test(uid ?? '')) throw new HttpError(400, 'Which child?')
  const ref = accounts().doc(uid)
  const d = (await ref.get()).data()
  if (!d || d.parentEmail !== email) throw new HttpError(404, 'Which child?')
  return { ref, d }
}

const mine = (col, uid) => db().collection(col).where('userId', '==', uid)

export async function kids({ link: token }, { nowMs = Date.now() } = {}) {
  const email = await parentOf(token, nowMs)
  const found = (await accounts().where('parentEmail', '==', email).get()).docs.filter((d) => d.data().status !== 'removing')
  return {
    kids: await Promise.all(found.map(async (doc) => {
      const uid = doc.id
      const a = doc.data()
      const [user, sessions, pieces, takes] = await Promise.all([
        db().doc(`users/${uid}`).get(),
        mine('practiceSessions', uid).select('date', 'durationMinutes').get(),
        mine('pieces', uid).select('title').get(),
        mine('recordings', uid).select('title', 'pieceName', 'date', 'duration').get(),
      ])
      const u = user.data() ?? {}
      const s = sessions.docs.map((d) => d.data())
      return {
        uid, name: u.displayName ?? '', id: u.friendCode ?? '', status: a.status, birthday: a.birthday, since: iso(a.createdAt),
        ...(a.stoppedAt ? { deletesOn: iso(a.stoppedAt + KEEP_STOPPED * DAY).slice(0, 10) } : {}),
        instrument: u.instrumentName ?? u.instrument ?? '',
        sessions: s.length,
        minutes: s.reduce((n, x) => n + (Number(x.durationMinutes) || 0), 0),
        pieces: pieces.docs.map((d) => String(d.data().title ?? '')).filter(Boolean),
        recordings: takes.docs.map((d) => ({ id: d.id, name: d.data().title || d.data().pieceName || 'Recording', date: String(d.data().date ?? '').slice(0, 10) }))
          .sort((x, y) => y.date.localeCompare(x.date)),
      }
    })),
  }
}

/** By owner's uid in `userId`; by the uid as the document's own id. */
const OWNED = ['practiceSessions', 'pieces', 'performances', 'recordings']
const BY_ID = ['practicePlans', 'practiceSummary', 'verifiedPractice', 'studioStats', 'leagueCards', 'friendPrefs', 'friendState', 'pushState', 'feedbackLimits', 'emailCodes']

/** Everything kept about the child, for the parent to download. */
export async function everything({ link: token, uid }, { nowMs = Date.now() } = {}) {
  await childOf(token, uid, nowMs)
  const out = { profile: (await db().doc(`users/${uid}`).get()).data() ?? {} }
  for (const c of OWNED) out[c] = (await mine(c, uid).get()).docs.map((d) => d.data())
  for (const c of ['practicePlans', 'practiceSummary']) {
    const d = (await db().doc(`${c}/${uid}`).get()).data()
    if (d) out[c] = [d]
  }
  return out
}

export const bucket = () => getStorage(app()).bucket(process.env.VITE_FIREBASE_STORAGE_BUCKET)

/** A link that plays one recording, for 15 minutes. */
export async function take({ link: token, uid, id }, { nowMs = Date.now() } = {}) {
  await childOf(token, uid, nowMs)
  if (!/^[\w-]{1,128}$/.test(id ?? '')) throw new HttpError(400, 'Which recording?')
  const r = (await db().doc(`recordings/${id}`).get()).data()
  if (r?.userId !== uid || typeof r.storagePath !== 'string' || !r.storagePath.startsWith(`recordings/${uid}/`)) throw new HttpError(404, 'That recording has gone.')
  const [url] = await bucket().file(r.storagePath).getSignedUrl({ action: 'read', expires: nowMs + 15 * 60_000 })
  return { url }
}

/** Takes the yes back: signed out everywhere, nothing more collected, deleted after KEEP_STOPPED days. */
export async function stop({ link: token, uid }, { nowMs = Date.now() } = {}) {
  const { ref } = await childOf(token, uid, nowMs)
  await db().doc(`users/${uid}`).update({ child: 'stopped' })
  await ref.update({ status: 'stopped', stoppedAt: nowMs })
  await adminAuth().updateUser(uid, { disabled: true })
  await adminAuth().revokeRefreshTokens(uid)
  return { status: 'stopped' }
}

export async function resume({ link: token, uid }, { nowMs = Date.now() } = {}) {
  const { ref } = await childOf(token, uid, nowMs)
  await adminAuth().updateUser(uid, { disabled: false })
  await db().doc(`users/${uid}`).update({ child: 'approved' })
  await ref.update({ status: 'approved', stoppedAt: FieldValue.delete() })
  return { status: 'approved' }
}

/** A new password for the child, who has no email to reset it with. */
export async function password({ link: token, uid, password: next }, { nowMs = Date.now() } = {}) {
  await childOf(token, uid, nowMs)
  await adminAuth().updateUser(uid, { password: goodPassword(next) })
  return { saved: true }
}

export async function remove({ link: token, uid }, { nowMs = Date.now() } = {}) {
  const { ref } = await childOf(token, uid, nowMs)
  await removeAccount(ref, nowMs)
  return { deleted: true }
}

async function removeAccount(ref, nowMs) {
  // Marked first: if anything below fails, the parent can press again and
  // the daily run finishes it.
  await ref.update({ status: 'removing' })
  await erase(ref.id)
  // A phone still holding its last sign-in could save something for up to
  // an hour more. The daily run clears that, then this.
  await ref.set({ deletedAt: nowMs })
}

/** Everything there is under this uid. Safe to run twice. */
async function erase(uid) {
  await adminAuth().deleteUser(uid).catch((e) => { if (e?.code !== 'auth/user-not-found') throw e })
  for (const folder of ['recordings', 'avatars', 'shares']) await bucket().deleteFiles({ prefix: `${folder}/${uid}/` })
  const by = (col, field) => db().collection(col).where(field, '==', uid).get()
  const found = await Promise.all([
    ...OWNED.map((c) => by(c, 'userId')),
    by('pushDevices', 'uid'), by('friendCodes', 'uid'), by('friendInvites', 'uid'), by('shares', 'ownerId'),
    db().collection(`friendCards/${uid}/cards`).get(),
  ])
  const refs = [...found.flatMap((s) => s.docs.map((d) => d.ref)), ...BY_ID.map((c) => db().doc(`${c}/${uid}`)), db().doc(`users/${uid}`)]
  for (let i = 0; i < refs.length; i += 400) {
    const batch = db().batch()
    refs.slice(i, i + 400).forEach((r) => batch.delete(r))
    await batch.commit()
  }
}

/* ── deleting your own account (Edit profile) ──────────────────────── */

/** Teacher-side records, by the field that names the teacher or the student. */
const STUDIO = ['studioInvites', 'inviteCodes', 'studioRequests', 'assignments', 'messages', 'announcements', 'teacherNotes', 'lessonSlots', 'studioStudents', 'families', 'invoices', 'studioLessons', 'lessonOccurrences', 'lessonNotes', 'practiceCorrections', 'teacherPractice']
const ABOUT_STUDENT = [['studioRequests', 'studentId'], ['assignments', 'studentId'], ['messages', 'studentId'], ['teacherNotes', 'studentId'], ['practiceCorrections', 'studentId'], ['lessonNotes', 'studentUid'], ['teacherPractice', 'studentUid']]

async function dropAll(query) {
  for (;;) {
    const snap = await query.limit(400).get()
    if (snap.empty) return
    const batch = db().batch()
    snap.docs.forEach((d) => batch.delete(d.ref))
    await batch.commit()
    if (snap.size < 400) return
  }
}

/**
 * The signed-in person deletes their own account. An under-13 account is
 * the parent's to delete, from the parent page. Friends are ended first,
 * so chats and shared recordings go with them; a teacher's students are
 * let go (they keep their own accounts); then everything under the uid.
 * Safe to run twice.
 */
export async function deleteSelf(uid) {
  const user = (await db().doc(`users/${uid}`).get()).data() ?? {}
  if (user.child) throw new HttpError(403, 'Your parent can delete this account from their parent page.')
  const { removeFriend } = await import('./friends.js')
  const pairs = await db().collection('friendships').where('members', 'array-contains', uid).get()
  for (const d of pairs.docs) {
    const friend = (d.data().members ?? []).find((m) => m !== uid)
    if (friend) await removeFriend(uid, friend)
  }
  await dropAll(db().collection('friendRequests').where('from', '==', uid))
  await dropAll(db().collection('friendRequests').where('to', '==', uid))
  if (user.role === 'teacher') {
    const students = await db().collection('users').where('teacherId', '==', uid).get()
    for (let i = 0; i < students.docs.length; i += 400) {
      const batch = db().batch()
      students.docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, { teacherId: null, studioName: '', teacherName: '', updatedAt: new Date().toISOString() }))
      await batch.commit()
    }
    for (const c of STUDIO) await dropAll(db().collection(c).where('teacherId', '==', uid))
    await db().doc(`studioSettings/${uid}`).delete()
  } else {
    for (const [c, field] of ABOUT_STUDENT) await dropAll(db().collection(c).where(field, '==', uid))
    // The teacher's roster line stays (their billing), only unlinked.
    const roster = await db().collection('studioStudents').where('uid', '==', uid).get()
    for (const d of roster.docs) await d.ref.update({ uid: FieldValue.delete() })
  }
  await erase(uid)
  return { deleted: true }
}

/* ── turning 13 ────────────────────────────────────────────────────── */

/** The app opened on (or after) the day: the account becomes a 13+ one. */
export async function birthday(uid, { nowMs = Date.now() } = {}) {
  const doc = await accounts().doc(uid).get()
  if (doc.data()?.status !== 'approved' || lateToday(nowMs) < doc.data().turns13) return { turned: false }
  await grow(doc, nowMs)
  return { turned: true }
}

async function grow(doc, nowMs) {
  const uid = doc.id
  const a = doc.data()
  const ref = db().doc(`users/${uid}`)
  const user = (await ref.get()).data()
  if (user?.child) {
    await ref.update({ child: FieldValue.delete(), turns13: FieldValue.delete(), turned13At: iso(nowMs), birthYear: Number(a.birthday.slice(0, 4)), updatedAt: iso(nowMs) })
    await sendToUser(uid, 'turned-13', {}, 'turned-13', nowMs).catch((e) => console.error('[family] push', e))
    await mailGrown(a.parentEmail, user.displayName ?? 'Your child').catch((e) => console.error('[family] mail', e))
  }
  await doc.ref.delete()
}

/** Their own email at last, proved with a code (api/auth/code.js): they sign in with it from now on. */
export async function addEmail(uid, { email, ticket }, { nowMs = Date.now() } = {}) {
  const to = address(email)
  const [user, account] = await Promise.all([db().doc(`users/${uid}`).get(), adminAuth().getUser(uid)])
  if (!user.data()?.turned13At || !isChildEmail(account.email)) throw new HttpError(400, 'Nothing to change.')
  const ref = db().doc(`emailCodes/e_${sha(to)}`)
  const d = (await ref.get()).data()
  if (!d?.ticket || d.ticketExpires < nowMs || !timingSafeEqual(Buffer.from(d.ticket, 'hex'), Buffer.from(sha(ticket), 'hex'))) throw new HttpError(400, 'Confirm your email again.')
  try {
    await adminAuth().updateUser(uid, { email: to, emailVerified: true })
  } catch (e) {
    if (e?.code === 'auth/email-already-exists') throw new HttpError(409, 'That email already has an account.')
    throw e
  }
  await user.ref.update({ email: to })
  await ref.delete()
  return { login: await adminAuth().createCustomToken(uid) }
}

/* ── the daily run ─────────────────────────────────────────────────── */

/** Birthdays, second emails and deletions that are due. Running it twice does nothing twice. */
export async function daily({ site, nowMs = Date.now() }) {
  const mark = db().doc('familyLimits/daily')
  const due = await db().runTransaction(async (tx) => {
    if (!usingEmulator && nowMs - ((await tx.get(mark)).data()?.ran ?? 0) < HOUR) return false
    tx.set(mark, { ran: nowMs })
    return true
  })
  if (!due) return { ran: false }

  const done = { expired: 0, birthdays: 0, confirmed: 0, removed: 0, failed: 0 }
  const each = async (query, count, run) => {
    for (const doc of (await query.limit(200).get()).docs) {
      try { await run(doc); done[count]++ } catch (e) { done.failed++; console.error('[family] daily', count, e) }
    }
  }
  await each(requests().where('createdAt', '<', nowMs - KEEP_REQUEST * DAY), 'expired', (d) => d.ref.delete())
  await each(db().collection('parentLinks').where('expires', '<', nowMs), 'expired', (d) => d.ref.delete())
  await each(db().collection('familyLimits').where('last', '<', nowMs - DAY), 'expired', (d) => d.ref.delete())
  await each(accounts().where('stoppedAt', '<', nowMs - KEEP_STOPPED * DAY), 'removed', (d) => removeAccount(d.ref, nowMs))
  await each(accounts().where('status', '==', 'removing'), 'removed', (d) => removeAccount(d.ref, nowMs))
  await each(accounts().where('deletedAt', '<', nowMs - 2 * HOUR), 'expired', async (d) => { await erase(d.id); await d.ref.delete() })
  await each(accounts().where('turns13', '<=', lateToday(nowMs)), 'birthdays', async (d) => { if (d.data().status === 'approved') await grow(d, nowMs) })
  await each(accounts().where('confirmAfter', '<', nowMs), 'confirmed', async (d) => {
    const name = (await db().doc(`users/${d.id}`).get()).data()?.displayName ?? 'your child'
    await mailConfirm(d.data().parentEmail, name, `${site}/parent`)
    await d.ref.update({ confirmAfter: FieldValue.delete() })
  })
  return { ran: true, ...done }
}
