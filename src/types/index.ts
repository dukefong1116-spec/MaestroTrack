import type { Quest } from '@/lib/friends/quests'
export type UserRole = 'student' | 'teacher'

export type InstrumentType =
  | 'piano'
  | 'violin'
  | 'viola'
  | 'cello'
  | 'flute'
  | 'clarinet'
  | 'saxophone'
  | 'trumpet'
  | 'trombone'
  | 'percussion'
  | 'voice'
  | 'guitar'
  /** Anything the list above does not name. */
  | 'other'

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced' | 'professional'

/* ── display and alert preferences ─────────────────────────────── */
export type ThemeChoice = 'system' | 'light' | 'dark'
export type AccentName = 'theme' | 'instrument' | 'coral' | 'indigo' | 'teal' | 'amber' | 'rose' | 'slate'
/** Each maps to real NotificationKind values the builders emit — see
 *  notifications.ts. Nothing here is a switch wired to nothing. */
export type NotifyKind =
  /** assignment-new */
  | 'assignments'
  /** assignment-returned, assignment-approved */
  | 'feedback'
  /** lesson-tomorrow, lesson-soon */
  | 'lessons'
  /** submission-received — teachers only */
  | 'submissions'
  /** The prompts on Today, which are a separate surface from the bell. */
  | 'nudges'
  /** league-passed, league-last-day, league-results — students only */
  | 'league'
  /** Friends: nudges, reactions, messages, duet milestones — students only */
  | 'friends'
  /** Practice reminders on the phone: the daily one, the evening one, freezes, pieces, performances. */
  | 'streak'
  /** The late-evening "your streak ends at midnight", even in quiet hours. */
  | 'lateStreak'
  /** Messages, pieces and joining — pushes about the studio. */
  | 'studio'
  /** Teachers: quiet students and the weekly summary. */
  | 'digest'

export type PracticeCategory =
  | 'Scales'
  | 'Technique'
  | 'Sight Reading'
  | 'Repertoire'
  | 'Memorization'
  | 'Ear Training'
  | 'Improvisation'

export type PerformanceType =
  | 'Competition'
  | 'Recital'
  | 'Audition'
  | 'Jury'
  | 'Masterclass'

export type TourCheckpoint = 'welcome' | 'today' | 'start' | 'streak' | 'history' | 'done'
/** Where a teacher is in their tutorial (lib/utils/teacherTour). */
export type TeacherTourCheckpoint =
  | 'welcome' | 'today' | 'students' | 'add-student' | 'calendar' | 'new-lesson' | 'lessons'
  | 'review' | 'review-tip' | 'billing' | 'billing-tip' | 'finish' | 'done'

export interface LeagueResult {
  week: string
  roomId: string
  fromTier: number
  toTier: number
  rank: number
  of: number
  xp: number
  maestro: boolean
  /** When the server wrote it — the week's end, as far as the bell knows. */
  at?: string
}

export interface LeagueState {
  tier?: number
  roomId?: string | null
  week?: string | null
  lastResult?: LeagueResult
  /** Weeks finished in the top three of a room of two or more. */
  topFinishes?: number
}

/** What a player in your room sees when they tap your row. Server-written. */
export interface LeagueCard {
  uid: string
  roomId: string
  name: string
  colour: number
  instrument: string | null
  level: string | null
  photo: string | null
  bannerImage: string | null
  bannerColor: string | null
  /** Timer minutes, Monday to Sunday. */
  days: number[]
  streak: number
  xp: number
  tier: number
  topFinishes: number
  badges: string[]
  updatedAt: string
}

export interface LeagueMember {
  name: string
  colour: number
  xp: number
  xpAt: string
  joinedAt: string
  passedBy?: { name: string; at: string }
}

export interface LeagueRoom {
  id: string
  week: string
  weekStart: string
  tier: number
  band: number
  endsAt: number
  status: 'open' | 'final'
  members: Record<string, LeagueMember>
}

/** One change to a student's streak rules; applies from `from` onward.
 *  `lessonDay`: Monday = 0 … Sunday = 6. `min` 0 means any practice. */
export interface StreakRuleEntry {
  from: string
  min: number
  lessonDay: number | null
}

export interface UserProfile {
  uid: string
  email: string
  /** The document versions a person acknowledged when the account was created. */
  legalAcceptance?: { termsVersion: string; privacyVersion: string; acceptedAt: string }
  role: UserRole
  displayName: string
  instrument?: InstrumentType
  /** The instrument's own name when it is not one of InstrumentType (then
   *  `instrument` is 'other'), from the first-run setup's "Other:" box or
   *  its longer list. */
  instrumentName?: string
  /** Everything picked in the first-run setup, main instrument first. */
  instruments?: string[]
  experienceLevel?: ExperienceLevel
  weeklyGoalMinutes?: number
  dailyGoalMinutes?: number
  monthlyGoalMinutes?: number
  /** First-run setup: days a week they practised when they joined. */
  practiceDaysPerWeek?: number
  /** The streak they committed to reaching (days), and the last goal
   *  already celebrated — so each goal's celebration plays once. */
  streakGoal?: number
  streakGoalReached?: number
  studioName?: string
  studioCode?: string
  teacherId?: string
  /** Written when a teacher accepts, so a student can be told whose
   *  studio they are in without reading the teacher's profile — which
   *  the rules do not permit. */
  teacherName?: string
  /** The teacher's profile photo, copied here for the same reason. */
  teacherAvatar?: string
  createdAt: string
  updatedAt: string
  reminderTime?: string
  reminderEnabled?: boolean
  theme?: ThemeChoice
  /** Set once somebody has actually used the Appearance screen. Absent
   *  means every preference below is a default the app wrote, not a
   *  choice the person made — see prefs.ts. */
  prefsVersion?: number
  /** Which colour the app wears. 'theme' (the default) is the app's own accent everywhere; 'instrument' gives the person's own screens their instrument's colour. */
  accent?: AccentName
  /** Percent; 100 is the app's own sizing. */
  displayScale?: number
  reduceMotion?: boolean
  /** Haptics on (the default) or off. */
  haptics?: boolean
  /** Which kinds of notification reach the bell. */
  notify?: Partial<Record<NotifyKind, boolean>>
  avatar?: string
  /** Dates (yyyy-MM-dd) rescued by a streak freeze. */
  streakFreezesUsed?: string[]
  /** Daily minimum and lesson day, as a history: each entry applies from
   *  its date on. See src/lib/streak/engine.js. */
  streakRules?: StreakRuleEntry[]
  /** Missed days a comeback brought back (yyyy-MM-dd). */
  streakRepaired?: string[]
  /** The metronome's tempo when last used — it starts there next time. */
  metronomeBpm?: number
  /** Badge ids whose unlock animation has already been shown. */
  badgesSeen?: string[]
  /** BadgeId → ISO date, written the first time a badge is seen as won.
   *  Absent for anything earned before this existed: that date is genuinely
   *  unknown, and a guessed one would read as fact. */
  badgeEarnedAt?: Record<string, string>
  /** BadgeIds shown on Today, in the order they were pinned. Capped at 3. */
  pinnedBadges?: string[]
  /** Set the first time the person pins or unpins anything themselves.
   *  The app fills the row for someone who never has, so that the feature
   *  is discovered; this is what stops it undoing their arrangement after. */
  badgePinsTouched?: boolean
  /** Piece ids already offered as "ready to call mastered?" — offered once each. */
  masteryPromptsSeen?: string[]
  /**
   * The first-run tour and the one-time intros after it. `dismissed`,
   * `completedAt` and `celebrated` are from the tour before this one and
   * are only ever read back as history now.
   */
  /** Student: messages from the teacher up to here have been read. */
  messagesReadAt?: string
  /**
   * Weekly league state — written only by the league server, never by the
   * app (the rules freeze it). See src/lib/league/rules.js.
   */
  league?: LeagueState
  /** The last league week whose result reveal has been watched. */
  leagueSeen?: string
  /** Settings → Privacy → Weekly leagues, switched off. */
  leagueOptOut?: boolean
  /** Settings → Privacy → "Show my profile to my league". On unless false. */
  leagueProfile?: boolean
  /** Friends: this student's invite code. Written only by the friends server. */
  friendCode?: string
  /** Friends: people this student blocked. Written only by the friends server. */
  blocked?: string[]
  /** Streak freezes earned by inviting friends. Written only by the friends server. */
  bonusFreezes?: number
  /**
   * Under 13, with a parent's approval ('stopped' once they take it back).
   * No friends, league, teacher or share links. Set only by the family
   * server; missing for everyone 13 or over and every account from before.
   */
  child?: 'approved' | 'stopped'
  /** An under-13's 13th birthday, 'yyyy-MM-dd', and when the account opened up. */
  turns13?: string
  turned13At?: string
  /** Students: year of birth, from sign-up. Kept for safety limits; never shown. */
  birthYear?: number
  /** Birthday month and day, 'MM-dd', from sign-up (13 and over): for a birthday celebration. */
  birthMonthDay?: string
  /** When each friend chat (by pair) was last opened, for the bell. */
  friendChatsReadAt?: Record<string, string>
  /** The strip behind the profile photo: an uploaded picture, else a plain colour (#rrggbb). */
  bannerImage?: string
  bannerColor?: string
  /** Teacher: per student, messages up to here have been read. */
  threadsReadAt?: Record<string, string>
  onboarding?: {
    dismissed?: boolean
    completedAt?: string
    /** Set once the "that's the tour" card has actually been shown. */
    celebrated?: boolean
    /** One-time intros already shown: 'library', 'progress', 'piece-prompt'. */
    seen?: string[]
    /**
     * Where a new student is in the first-run tour. Written at sign-up as
     * 'welcome', so only accounts made since the tour existed are ever
     * walked through it; 'done' when it is over. Only checkpoints are kept
     * here — the steps inside the first session live in memory, so a
     * reload mid-session falls back to "tap Start" rather than stranding
     * anyone. See lib/utils/tour.
     */
    tour?: TourCheckpoint
    /** Started again from Settings, so it can be skipped. */
    replay?: boolean
    /** A teacher's tutorial: absent until begun (every teacher sees it once). */
    teacherTour?: TeacherTourCheckpoint
    /** The teacher's tutorial, started again from Settings: skippable. */
    teacherReplay?: boolean
    teacherCompletedAt?: string
  }
  /**
   * Everything that became true before this has been seen.
   *
   * A watermark rather than a list of ids: notifications are derived, so
   * there is nothing to mark individually, and one timestamp cannot grow
   * without bound the way an ever-appended array would.
   */
  notificationsReadAt?: string
}

export interface PracticeSession {
  id: string
  userId: string
  date: string
  durationMinutes: number
  /** The category with the most minutes — the whole session, when there
   *  is only one. Kept on every session so everything that reads a single
   *  category still works unchanged. */
  category: PracticeCategory
  /**
   * Minutes per category, when a session covered more than one. Absent on
   * single-category sessions and on everything saved before this existed;
   * read it through minutesByCategory, which treats both the same. The
   * values always sum exactly to durationMinutes.
   */
  categoryMinutes?: Partial<Record<PracticeCategory, number>>
  /**
   * Minutes per piece (by piece id), when a session covered more than one.
   * `pieceName` still holds the main piece's id, so everything that reads
   * one piece works unchanged; read both through lib/utils/sessionPieces.
   */
  pieceMinutes?: Record<string, number>
  pieceName?: string
  difficultyRating: number
  confidenceRating: number
  notes?: string
  createdAt: string
  /**
   * Stamped by the practice timer, for the weekly league: only timer
   * sessions count there. Frozen once written (see the rules). Absent on
   * sessions typed into the Practice Log.
   */
  source?: 'timer'
  /** What the timer itself measured, in whole minutes. */
  timedMinutes?: number
  /** The league server's signed ticket from when the timer started. */
  ticket?: string
  /** Set only when the session was renamed ("Sat, Dec 6" is shown otherwise). */
  title?: string
  /** The student's own plan for this session, as it stood when saved. Private: never shown to a teacher. */
  plan?: { items: { text: string; done: boolean }[] }
}

/** One step of a practice plan. */
export interface PlanItem {
  id: string
  text: string
  /** Where it came from: typed, or picked from a suggestion. */
  source: 'own' | 'piece' | 'category' | 'assignment'
  /** The piece or assignment id it was suggested from. */
  ref?: string
}

/** practicePlans/{uid}: the plan waiting for the next session. Only the student can read it. */
export interface NextPlan {
  userId: string
  items: PlanItem[]
  /** Steps left unticked last time, waiting for "Add them?". */
  leftover: PlanItem[]
  updatedAt: string
}

export interface Piece {
  id: string
  userId: string
  title: string
  composer?: string
  difficulty: number
  status: 'active' | 'archived' | 'mastered'
  totalMinutes: number
  sessionCount: number
  completionPercentage: number
  confidenceHistory: { date: string; value: number }[]
  startedAt: string
  updatedAt: string
  targetDate?: string
  notes?: string
  /** The student's teacher can see it (chosen when adding; older pieces: no). */
  sharedWithTeacher?: boolean
  /** Put in the student's Library by their teacher. */
  addedBy?: 'teacher'
  addedByName?: string
}

export interface Recording {
  id: string
  userId: string
  pieceId?: string
  /**
   * What you called this take.
   *
   * Separate from pieceName, which means "what piece this was" and is
   * real data the Research page groups on. Overloading that field to
   * carry a nickname would corrupt it. Absent on every take made before
   * naming existed, hence optional and hence the fallback at display.
   */
  title?: string
  pieceName: string
  date: string
  /** Where the audio is in Storage. Every take saved since recordings
   *  became private; played through recordingAudio. */
  storagePath?: string
  /** A download URL, on takes saved before that. Plays for anyone who
   *  has it — kept only so those older takes still play. */
  audioUrl?: string
  notes?: string
  duration?: number
  createdAt: string
  /** Set when the clip was captured inside a practice session. */
  sessionId?: string
  /**
   * Set only when the take is attached to a submitted assignment. It is
   * what the security rules check, so practice takes stay private by
   * default and a teacher hears only what was handed to them.
   */
  sharedWithTeacher?: boolean
  /** Friends this take was sent to. The rules check it before anyone else can play it. */
  sharedWith?: string[]
}

export interface Goal {
  id: string
  userId: string
  type: 'daily' | 'weekly' | 'monthly'
  targetMinutes: number
  period: string
  achievedMinutes: number
  completed: boolean
  completedAt?: string
  createdAt: string
}

export interface Performance {
  id: string
  userId: string
  eventName: string
  type: PerformanceType
  date: string
  location?: string
  pieces: string[]
  preparationPercentage: number
  notes?: string
  createdAt: string
}

/**
 * Something a message is about, shown as a card in the chat — the way a
 * shared post appears in a DM. Only the id is stored; the card reads the
 * item itself, so a rename shows and a deleted one says so.
 */
export interface MessageAttachment {
  kind: 'recording' | 'assignment'
  id: string
}

/** One message between a teacher and a student. One thread per pair. */
export interface Message {
  id: string
  teacherId: string
  studentId: string
  from: 'teacher' | 'student'
  /** May be empty when the message is only a shared item. */
  text: string
  createdAt: string
  attachment?: MessageAttachment
}

export interface TeacherNote {
  id: string
  teacherId: string
  studentId: string
  content: string
  createdAt: string
  updatedAt: string
}

export interface Reminder {
  id: string
  userId: string
  type: 'daily_practice' | 'goal_progress' | 'piece_neglected' | 'streak_risk'
  message: string
  read: boolean
  createdAt: string
}

export interface LessonSlot {
  id: string
  teacherId: string
  studentId: string
  studentName: string
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6
  startTime: string
  durationMinutes: number
  createdAt: string
  updatedAt: string
  /**
   * Set only on lessons made from the teacher's studio calendar (see
   * lib/studio/studentLessons): a one-off on this date instead of every
   * week, and the dates a weekly lesson does not happen because it was
   * moved or cancelled. Absent on every slot made the old way.
   */
  date?: string
  skipDates?: string[]
  /** Where it happens, if the teacher said (studio calendar only). */
  where?: string
  /** For a lesson moved from its usual day: the date it was moved from. */
  movedFrom?: string
}

/** A teacher's note to the whole studio. See lib/firebase/announcements. */
export interface Announcement {
  id: string
  teacherId: string
  text: string
  createdAt: string
}

/** One attempt at handing work in. Append-only: a returned assignment is
 *  resubmitted, and the trail of attempts is the record of the work. */
export interface Submission {
  at: string
  note?: string
  /** Ids of recordings already captured in practice sessions. */
  recordingIds?: string[]
  /** Minutes practised on the assignment at the moment of submitting. */
  minutesAtSubmission?: number
}

/** A teacher's response to a submission. Also append-only. */
export interface TeacherFeedback {
  at: string
  verdict: 'approved' | 'returned'
  note?: string
  /** A spoken note from the teacher, stored with the studio's attachments. */
  voice?: { storagePath: string; seconds: number }
}

export interface Assignment {
  id: string
  teacherId: string
  studentId: string
  title: string
  description?: string
  dueDate?: string
  category?: PracticeCategory
  targetMinutes?: number
  /**
   * Both vocabularies, deliberately. 'active' | 'completed' | 'dismissed'
   * are what existing documents carry; the rest are the review loop. Kept
   * as a union rather than widened to string so a typo is still a compile
   * error. Nothing compares this field directly — reads go through
   * normaliseStatus in lib/utils/assignments, which understands both.
   */
  status:
    | 'active' | 'completed' | 'dismissed'
    | 'assigned' | 'submitted' | 'returned' | 'approved' | 'cancelled'
  completedAt?: string
  createdAt: string
  updatedAt: string
  /** Set when the work is tied to a specific piece, enabling auto-progress. */
  pieceId?: string
  /** Teacher wants to hear it, not just be told it is done. */
  requiresRecording?: boolean
  /**
   * Minutes required *each day*, from the day it was set until its due
   * date — "thirty minutes a day until our next lesson". Distinct from
   * targetMinutes, which is a single total to reach by the deadline.
   */
  dailyTargetMinutes?: number
  /**
   * Which kind of assignment this is. Absent on everything created before
   * the distinction existed, so it is inferred rather than required — see
   * assignmentType in lib/utils/assignments.
   */
  type?: 'task' | 'daily'
  submissions?: Submission[]
  feedback?: TeacherFeedback[]
  /**
   * The studio record this is for. Always set on work made from the studio
   * pages; the only link for a student not on the app yet, whose
   * `studentId` is '' until they join.
   */
  rosterId?: string
  /** Files the teacher attached: a demo, the score. */
  attachments?: AssignmentAttachment[]
}

export interface AssignmentAttachment {
  kind: 'audio' | 'video' | 'pdf' | 'image'
  name: string
  storagePath: string
}

/**
 * One invitation to one student.
 *
 * The document id is the token — 16 random bytes, base64url — and the
 * token is the whole secret, so the document is readable by anyone
 * holding it and listable by nobody. That is what lets the link work
 * before the person it was sent to has an account.
 *
 * It therefore carries nothing private. The teacher does not name the
 * invite; the student's name arrives on the request, once they claim it.
 *
 * `expiresAt` is a Firestore Timestamp while every other date in this
 * file is an ISO string. Security rules cannot parse an ISO string, and
 * the expiry has to be enforced in the rules rather than only in the
 * client — so this one field is stored in the type the rules can compare
 * against `request.time`.
 */
export interface StudioInvite {
  /** The document id, and the secret. */
  token: string
  teacherId: string
  teacherName: string
  studioName: string
  createdAt: string
  updatedAt?: string
  /** Firestore Timestamp. See the note above. */
  expiresAt: Date
  status: 'open' | 'claimed' | 'revoked'
}

/**
 * The short code a teacher can read out in a lesson, pointing at an
 * invite. A pointer document rather than a field, so resolving a code is
 * one read by id and never a query over invitations.
 */
export interface InviteCode {
  /** The document id: six characters, no I/O/0/1. */
  code: string
  token: string
  teacherId: string
  expiresAt: Date
}

/**
 * A student asking to join a studio, waiting on the teacher's answer.
 *
 * The document id is always `${studentId}_${teacherId}`. That is load
 * bearing twice over: a rule can fetch the request by id when the teacher
 * accepts, with no query, and a student can have only one open request
 * per teacher, so the collection cannot be flooded.
 */
export interface StudioRequest {
  id: string
  studentId: string
  teacherId: string
  studentName: string
  instrument?: InstrumentType
  inviteToken: string
  createdAt: string
  status: 'pending' | 'accepted' | 'declined'
  decidedAt?: string
}

export interface AnalyticsSummary {
  totalMinutesThisWeek: number
  totalMinutesThisMonth: number
  currentStreak: number
  longestStreak: number
  weeklyGoalPercentage: number
  consistencyScore: number
  mostPracticedCategory: PracticeCategory | null
  avgDailyMinutes: number
}

export interface DailyPracticeData {
  date: string
  minutes: number
  sessions: number
}

export interface CategoryData {
  category: PracticeCategory
  minutes: number
  percentage: number
}

/**
 * What a student's classmates may see: how long they practised each day,
 * and nothing else. No pieces, no categories, no notes, no sessions.
 */
export interface StudioStats {
  uid: string
  displayName: string
  instrument?: InstrumentType
  /**
   * Which studio this belongs to. Stored on the document so classmates can
   * be found with a single query — without it, a leaderboard would have to
   * read everyone's profile to work out who shares a teacher.
   */
  teacherId?: string
  currentStreak: number
  /** 'yyyy-MM-dd' -> minutes practised that day. */
  dailyMinutes: Record<string, number>
  updatedAt: string
}

/**
 * What a student's teacher may see. Everything the teacher's charts need,
 * derived down to per-day totals — so a teacher never reads a practice
 * session document, and therefore never sees the thoughts pad.
 */
export interface PracticeSummary {
  uid: string
  dailyMinutes: Record<string, number>
  /** 'yyyy-MM-dd' -> category -> minutes. */
  dailyCategories: Record<string, Record<string, number>>
  totalSessions: number
  updatedAt: string
  /**
   * The last few sessions, one line each: when, how long, what kind. Lets
   * the teacher see the log and suggest a correction to a single entry
   * without ever reading a session document — so still nothing from the
   * thoughts pad, and no piece names.
   */
  recentSessions?: SummarySession[]
}

export interface SummarySession {
  id: string
  date: string
  minutes: number
  category: string
}

/* ── Teacher studio ─────────────────────────────────────────────────────
 * Everything below is the teacher's own records. Dates are local
 * 'yyyy-MM-dd', times 'HH:mm', money in whole cents.
 */

/** One student the teacher teaches — on the app or not. */
export interface RosterStudent {
  id: string
  teacherId: string
  /** Their account, once they have one and are in the studio. */
  uid: string | null
  name: string
  instrument?: InstrumentType | string
  familyId?: string
  /** Absent or null: the studio default. */
  lessonMinutes?: number | null
  /** Absent or null: the price of their lesson length in the studio settings. */
  priceCents?: number | null
  /** Manual corrections to the make-up credits the policy works out. */
  creditAdjust?: number
  parentName?: string
  email?: string
  phone?: string
  /** What they are working on, kept by the teacher. */
  repertoire?: RepertoireItem[]
  status: 'active' | 'left'
  createdAt: string
  updatedAt: string
}

export interface FamilyContact { name: string; email?: string; phone?: string }

export interface Family {
  id: string
  teacherId: string
  name: string
  contacts: FamilyContact[]
  createdAt: string
  updatedAt: string
}

export interface LessonType { id: string; name: string; minutes: number; priceCents: number; group?: boolean }
export interface CalendarTag { id: string; name: string; color: string }

export interface StudioSettings {
  teacherId: string
  defaultLessonMinutes: number
  lessonTypes: LessonType[]
  tags: CalendarTag[]
  policy: {
    teacherCancelCredit: boolean
    noticeCredit: boolean
    creditExpiryDays: number | null
  }
  /** Calendar hours shown, 0–24. */
  dayStart: number
  dayEnd: number
  updatedAt: string
}

/** A lesson or class that happens every week. */
export interface StudioLesson {
  id: string
  teacherId: string
  rosterIds: string[]
  /** The accounts among rosterIds — what lets a student read it. */
  studentUids: string[]
  title: string
  tagId: string
  /** 0 = Sunday, as on LessonSlot. */
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6
  startTime: string
  durationMinutes: number
  /** Set for groups, or a lesson made a fixed length: it no longer follows the student's length. */
  fixedMinutes?: number | null
  where?: string
  startsOn: string
  endsOn?: string | null
  createdAt: string
  updatedAt: string
}

export type AttendanceMark = 'present' | 'student_cancel' | 'teacher_cancel' | 'missed'

/**
 * One dated lesson: a weekly lesson on a particular date that something
 * happened to (moved, resized, attended, cancelled), or a one-off.
 * A weekly lesson's is keyed `${lessonId}_${originalDate}`.
 */
export interface LessonOccurrence {
  id: string
  teacherId: string
  lessonId?: string
  originalDate?: string
  rosterIds: string[]
  studentUids: string[]
  title: string
  tagId: string
  date: string
  startTime: string
  durationMinutes: number
  where?: string
  cancelled?: boolean
  attendance?: Record<string, AttendanceMark>
  carried?: { text: string; state: 'open' | 'covered' | 'carried' }[]
  /** A make-up: whose credit it uses. */
  makeupFor?: string
  createdAt: string
  updatedAt: string
}

export interface LessonNote {
  id: string
  teacherId: string
  rosterId: string
  /** The student's account, or '' — and only 'shared' notes are ever readable by them. */
  studentUid: string
  date: string
  occurrenceId?: string
  visibility: 'shared' | 'private'
  text: string
  createdAt: string
  updatedAt: string
}

export interface InvoiceLine {
  rosterId: string
  text: string
  /** Negative for a credit. */
  amountCents: number
  /** What the line is: lessons charged, a credit, extras from last month, or added by hand. */
  kind?: 'lessons' | 'group' | 'credit' | 'extra' | 'manual'
  /** The lessons (calendar keys) this line charges or credits, so next month can settle up. */
  keys?: string[]
}
export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'venmo' | 'zelle' | 'check' | 'other'
export interface Payment { at: string; amountCents: number; method: PaymentMethod; note?: string }

export interface Invoice {
  id: string
  teacherId: string
  /** The student this invoice is for. Absent on the older family invoices. */
  rosterId?: string
  /** The payment group (or, on older invoices, the family) it belongs to. */
  familyId?: string
  /** 'yyyy-MM' */
  period: string
  lines: InvoiceLine[]
  totalCents: number
  payments: Payment[]
  dueOn: string
  sentAt?: string
  remindedAt?: string[]
  status: 'open' | 'void'
  createdAt: string
  updatedAt: string
}

/** The teacher suggests; the student decides. */
export interface PracticeCorrection {
  id: string
  teacherId: string
  studentId: string
  sessionId: string
  sessionDate: string
  fromMinutes: number
  toMinutes: number
  reason?: string
  status: 'pending' | 'accepted' | 'declined'
  createdAt: string
  decidedAt?: string
}

/** Practice the teacher records for a student. Shown, never counted toward the league. */
export interface TeacherPracticeEntry {
  id: string
  teacherId: string
  rosterId: string
  studentUid: string
  date: string
  minutes: number
  what?: string
  createdAt: string
}

export type RepertoireStatus = 'learning' | 'polishing' | 'ready' | 'done'
export interface RepertoireItem {
  id: string
  title: string
  kind: 'piece' | 'skill'
  status: RepertoireStatus
  tempo?: string
  notes?: string
  /** Each change of status, for the progress report. */
  history: { at: string; status: RepertoireStatus }[]
}

/* ── friends ─────────────────────────────────────────────────────── */

export type Reaction = 'bravo' | 'encore' | 'fermata'

/** What a friend sees of you: copied onto the friendship by the server. */
export interface FriendPerson {
  name: string
  avatar?: string
  instrument?: InstrumentType
}

/** friendships/{pairId} — the two uids sorted and joined by '_'. Written only by the server. */
export interface Friendship {
  id: string
  members: [string, string]
  people: Record<string, FriendPerson>
  since: string
  by: string
  /** Either friend is under 13: chat is stickers and quick replies only, no recordings. */
  kid: boolean
  /** Each friend's practice days (10+ minutes, or a freeze), their own local dates, newest last. */
  days: Record<string, string[]>
  duet: {
    on: boolean
    startedAt?: string
    count: number
    best: number
    through?: string
    milestone?: number
  }
  /** Each friend's last known time zone, minutes east of UTC. */
  tz?: Record<string, number>
  /** The friend quest: today's shape (lib/friends/quests), or a week of minutes from before the bank. */
  quest?: Quest | { week: string; goal: number; minutes: Record<string, number>; done: boolean }
  /** Quests done before, newest last, so the draw stays fresh. */
  questLog?: { type: string; start: string; done: boolean }[]
  /** A duet asked for and not yet answered. */
  duetInvite?: { by: string; at: string }
  /** When each friend last nudged the other. */
  nudged?: Record<string, string>
  /** Each friend's nudges today (the other's day), for the limits. */
  nudges?: Record<string, string[]>
  /** Each friend's newest reaction to a message of the other's, for the bell. */
  reacted?: Record<string, { id: string; k: string; at: string }>
  updatedAt: string
}

/** friendRequests/{from}_{to} — asked by Femata ID. Written only by the server. */
export interface FriendRequest {
  id: string
  from: string
  to: string
  people: Record<string, FriendPerson>
  at: string
}

/** friendPrefs/{uid}: what this student shares and allows. Friends can read it. */
export interface FriendPrefs {
  showPractice: boolean
  showPieces: boolean
  nudges: boolean
  /** Always on, and nothing asks: still written because the rules expect it. */
  takes: boolean
  quiet: { from: number; to: number }
  updatedAt?: string
}

/** friendCards/{uid}/cards/{sessionId}: one saved session, as friends see it. */
export interface FriendCard {
  id: string
  owner: string
  date: string
  minutes: number
  pieces: string[]
  categories: string[]
  streak: number
  takeId?: string
  big?: { kind: 'piece-done' | 'best-streak' | 'promoted'; label: string }
  bravos: Record<string, { k: Reaction; at: string }>
  createdAt: string
}

/** chats/{pairId}/messages/{id}. */
export interface FriendMessage {
  id: string
  from: string
  kind: 'text' | 'quick' | 'sticker' | 'card' | 'take' | 'photo' | 'video'
  text?: string
  sticker?: string
  cardId?: string
  takeId?: string
  /** A photo or video: its file in chats/{pairId}/{from}/, its shape, a video's length. */
  media?: { file: string; w: number; h: number; secs?: number }
  /** Each person's reaction, by uid: a key of CHAT_REACTIONS. */
  reactions?: Record<string, string>
  createdAt: string
}
