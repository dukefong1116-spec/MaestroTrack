#!/usr/bin/env node
/**
 * The App Review demo accounts: a student and a teacher in their own demo
 * studio, with a week of practice, pieces, an assignment, a teacher
 * message and a friend to chat with. Apple's reviewer signs in with the
 * two logins this prints (App Store Connect → App Review Information).
 * Kept for every future review; nobody else is in the demo studio.
 *
 *   node scripts/review-accounts.mjs                 the local emulator
 *   node scripts/review-accounts.mjs --production --key <service-account.json>
 *
 * Safe to run again: same accounts, sample data refreshed, NEW passwords
 * (update App Store Connect). Production asks you to type the project id.
 */
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'

const PROJECT = 'maestrotrack-3c2cf'
const args = process.argv.slice(2)
const production = args.includes('--production')
if (production) {
  const key = args[args.indexOf('--key') + 1]
  if (!args.includes('--key') || !key) throw new Error('Production needs --key <service-account.json>.')
  process.env.FIREBASE_SERVICE_ACCOUNT = readFileSync(key, 'utf8')
  if (JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT).project_id !== PROJECT) throw new Error(`That key is not for ${PROJECT}.`)
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const typed = await rl.question(`This adds 3 demo accounts and sample data to the LIVE project. Type ${PROJECT} to go on: `)
  rl.close()
  if (typed.trim() !== PROJECT) { console.log('Stopped. Nothing changed.'); process.exit(1) }
} else {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8085'
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099'
  process.env.GCLOUD_PROJECT ??= 'demo-maestrotrack'
}

const { db, adminAuth } = await import('../api/_lib/admin.js')
const Fr = await import('../api/_lib/friends.js')

const now = new Date()
const iso = (d) => d.toISOString()
const day = (n) => { const d = new Date(now); d.setDate(d.getDate() - n); return d }
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const password = () => `Femata-${randomBytes(6).toString('base64url')}`
const legal = { termsVersion: 'prelaunch-2026-11-24', privacyVersion: 'prelaunch-2026-12-28', acceptedAt: iso(now) }

const T = { uid: 'review-teacher', email: 'review-teacher@femataus.com', name: 'Ms. Rivera', studio: 'Femata Demo Studio' }
const S = { uid: 'review-student', email: 'review-student@femataus.com', name: 'Alex' }
const F = { uid: 'review-friend', email: 'review-friend@femataus.com', name: 'Sam' }

async function account(p, pw) {
  const fields = { email: p.email, password: pw, displayName: p.name, emailVerified: true, disabled: false }
  await adminAuth().getUser(p.uid).then(() => adminAuth().updateUser(p.uid, fields), () => adminAuth().createUser({ uid: p.uid, ...fields }))
}
const profile = (p, role, extra = {}) => db().doc(`users/${p.uid}`).set({
  email: p.email, role, displayName: p.name, legalAcceptance: legal, birthYear: 2001,
  instrument: 'violin', experienceLevel: 'intermediate', weeklyGoalMinutes: 150, dailyGoalMinutes: 25, monthlyGoalMinutes: 600,
  reminderEnabled: false, theme: 'light', createdAt: iso(day(30)), updatedAt: iso(now), ...extra,
}, { merge: true })

const pw = { teacher: password(), student: password() }
await account(T, pw.teacher)
await account(S, pw.student)
await account(F, password()) // never signed into: only there to be a friend
await profile(T, 'teacher', { studioName: T.studio, onboarding: { teacherTour: 'done' } })
await profile(S, 'student', { teacherId: T.uid, studioName: T.studio, teacherName: T.name, onboarding: { tour: 'done' } })
await profile(F, 'student', { instrument: 'cello', onboarding: { tour: 'done' } })

// A week of practice and two pieces.
const pieces = [['review-piece-1', 'Meditation from Thaïs', 'Massenet'], ['review-piece-2', 'Minuet in G', 'Bach']]
for (const [id, title, composer] of pieces) {
  await db().doc(`pieces/${id}`).set({ userId: S.uid, title, composer, difficulty: 3, status: 'active', totalMinutes: 95, sessionCount: 4, completionPercentage: 60, confidenceHistory: [{ date: ymd(day(6)), value: 2 }, { date: ymd(day(1)), value: 4 }], startedAt: iso(day(20)), updatedAt: iso(day(1)), sharedWithTeacher: true })
}
const cats = ['Scales', 'Technique', 'Sight Reading']
for (let n = 0; n < 7; n++) {
  const d = day(n + 1)
  await db().doc(`practiceSessions/review-session-${n}`).set({ userId: S.uid, teacherId: T.uid, date: ymd(d), durationMinutes: 20 + (n % 3) * 10, category: cats[n % 3], pieceName: pieces[n % 2][1], difficultyRating: 3, confidenceRating: 4, notes: n === 0 ? 'Shifting to 3rd position felt smoother today.' : '', createdAt: iso(d) })
}
// The teacher's side: an assignment and a message.
await db().doc('assignments/review-assignment-1').set({ teacherId: T.uid, studentId: S.uid, title: 'G major scale, 2 octaves', description: 'Slow and even, with a tuner. Record one take for me.', category: 'Scales', targetMinutes: 60, status: 'assigned', requiresRecording: true, createdAt: iso(day(3)), updatedAt: iso(day(3)), dueDate: ymd(day(-4)) })
await db().doc('messages/review-message-1').set({ teacherId: T.uid, studentId: S.uid, from: 'teacher', text: 'Great work on the Massenet this week, Alex! Keep the bow slow in bar 12.', createdAt: iso(day(1)) })

// A friend, through the real friend code (Femata IDs), and a short chat.
await Fr.chooseId(F.uid, 'sam_cello').catch(() => {})
const pair = [S.uid, F.uid].sort().join('_')
if (!(await db().doc(`friendships/${pair}`).get()).exists) {
  await Fr.request(S.uid, 'sam_cello')
  await Fr.accept(F.uid, S.uid)
}
const chat = [['review-chat-1', F.uid, 'Did you practise today? 🎻'], ['review-chat-2', S.uid, 'Yes! 30 minutes of scales.'], ['review-chat-3', F.uid, 'Nice, our duet streak is safe 🔥']]
for (const [i, [id, from, text]] of chat.entries()) await db().doc(`chats/${pair}/messages/${id}`).set({ from, kind: 'text', text, createdAt: iso(new Date(+day(1) + i * 60_000)) })

console.log(`\nDemo accounts ready (${production ? 'LIVE project' : 'emulator'}). Put these in App Store Connect → App Review Information:\n`)
console.log(`  Student   ${S.email}   ${pw.student}`)
console.log(`  Teacher   ${T.email}   ${pw.teacher}\n`)
process.exit(0)
