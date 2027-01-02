import { Suspense, lazy, useEffect, useState } from 'react'
import { onWidgetLink, routeForLink } from '@/lib/nativeWidgets'
import { useLiveActivity } from '@/hooks/useLiveActivity'
import { useStudentWidgets, useTeacherWidgets } from '@/hooks/useWidgetSync'
import { lazyPage } from '@/lib/lazyPage'
import { setOpeningPage } from '@/lib/openingPage'
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate, Outlet } from 'react-router-dom'
import { armAudioContext } from '@/lib/utils/sound'
import { useAuthInit } from '@/hooks/useAuth'
import { useStudentData } from '@/hooks/useStudentData'
import { useSummarySync } from '@/hooks/useSummarySync'
import { useTeacherData } from '@/hooks/useTeacherData'
import { useStudioUpkeep } from '@/hooks/useStudioData'
import { useStudioNameSync } from '@/hooks/useStudioNameSync'
import { useLessonDaySync } from '@/hooks/useLessonDaySync'
import { useLeagueSync } from '@/hooks/useLeagueSync'
import { useFriends } from '@/hooks/useFriends'
import DuetMoment from '@/components/friends/DuetMoment'
import { FRIENDS_ON } from '@/lib/friends/flag'
import { useThirteen } from '@/hooks/useThirteen'
import { useChild } from '@/lib/family/family'
import { useStreakUpkeep } from '@/hooks/useStreak'
import LeagueResultGate from '@/components/league/LeagueResultGate'
import BadgeMomentHost from '@/components/celebration/BadgeMomentHost'
import ShareHost from '@/components/share/ShareHost'
import StudioJoinedMoment from '@/components/celebration/StudioJoinedMoment'
import { useAuth } from '@/hooks/useAuth'
import ProtectedRoute from '@/features/auth/ProtectedRoute'
import AppLayout from '@/components/layout/AppLayout'
import LaunchScreen from '@/components/launch/LaunchScreen'
import { rememberLogin } from '@/lib/lastLogin'
import PendingUploads from '@/components/common/PendingUploads'
import TourLayer from '@/components/onboarding/TourLayer'

/**
 * Login is loaded eagerly — it is the first thing anyone sees, and making
 * the entry screen wait on a second request to show a password box would
 * trade one delay for another.
 */
// Lazy like every other page: someone already signed in never needs the
// sign-in form or the form libraries it brings.
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'))

/**
 * Everything else arrives when it is actually visited.
 *
 * The whole app used to ship as one 1.77MB file, so signing in meant
 * downloading the charting library, the teacher dashboard, the metronome,
 * the tuner, the pitch detector, the recorder and every celebration
 * animation before the email field could be typed into. A student never
 * opens a teacher page; a teacher never opens the practice session. Each
 * screen now costs only the people who go there.
 */
const BirthdayGate = lazy(() => import('@/pages/onboarding/BirthdayGate'))
const ParentPage = lazy(() => import('@/pages/ParentPage'))
const UnlockedPage = lazy(() => import('@/pages/student/UnlockedPage'))
const StartPage = lazy(() => import('@/pages/onboarding/StartPage'))
const StreakGoalHost = lazy(() => import('@/components/streak/StreakGoalHost'))
const SetupPage = lazy(() => import('@/pages/onboarding/SetupPage'))
const TeacherSetupPage = lazy(() => import('@/pages/onboarding/TeacherSetupPage'))
const PublicProfilePage = lazy(() => import('@/pages/PublicProfilePage'))
const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage'))
const JoinPage = lazy(() => import('@/pages/auth/JoinPage'))

const loadStudentDashboardPage = lazyPage(() => import('@/pages/student/StudentDashboard'))
const loadStudentDashboard = loadStudentDashboardPage.load
const loadPracticeLogPage = lazyPage(() => import('@/pages/student/PracticeLogPage'))
const loadPracticeLog = loadPracticeLogPage.load
const loadSessionPage = lazyPage(() => import('@/pages/student/SessionPage'))
const loadSession = loadSessionPage.load
const loadLibraryPage = lazyPage(() => import('@/pages/student/LibraryPage'))
const loadLibrary = loadLibraryPage.load
const loadPracticeProgressPage = lazyPage(() => import('@/pages/student/PracticeProgressPage'))
const loadPracticeProgress = loadPracticeProgressPage.load
const loadLeaguePage = lazyPage(() => import('@/pages/student/LeaguePage'))
const loadLeague = loadLeaguePage.load
const loadStreakPage = lazyPage(() => import('@/pages/student/StreakPage'))
const loadStreak = loadStreakPage.load
const loadStudioPage = lazyPage(() => import('@/pages/student/StudioPage'))
const loadStudio = loadStudioPage.load
const StudentDashboard = loadStudentDashboardPage.Page
const PracticeLogPage = loadPracticeLogPage.Page
const SessionPage = loadSessionPage.Page
const LibraryPage = loadLibraryPage.Page
const PracticeProgressPage = loadPracticeProgressPage.Page
const LeaguePage = loadLeaguePage.Page
const loadFriendsPage = lazyPage(() => import('@/pages/student/FriendsPage'))
const FriendsPage = loadFriendsPage.Page
const DuetPage = lazy(() => import('@/pages/student/DuetPage'))
const FriendChatPage = lazy(() => import('@/pages/student/FriendChatPage'))
const FriendInvitePage = lazy(() => import('@/pages/FriendInvitePage'))
const FriendsSettingsPage = lazy(() => import('@/pages/settings/FriendsSettingsPage'))
const StreakPage = loadStreakPage.Page
const StudioPage = loadStudioPage.Page
const loadStudioMessagesPage = lazyPage(() => import('@/pages/student/StudioMessagesPage'))
const StudioMessagesPage = loadStudioMessagesPage.Page
const StudioAssignmentsPage = lazy(() => import('@/pages/student/StudioAssignmentsPage'))
const loadSettingsPage = lazyPage(() => import('@/pages/student/SettingsPage'))
const loadSettings = loadSettingsPage.load
const SettingsPage = loadSettingsPage.Page
const JoinStudioPage = lazy(() => import('@/pages/student/JoinStudioPage'))
import BackendBadge from '@/components/common/BackendBadge'
import { useStudentReminders, useTeacherReminders } from '@/hooks/useReminders'

const ProfilePage = lazy(() => import('@/pages/student/ProfilePage'))
const ProfilePhotoPage = lazy(() => import('@/pages/student/ProfilePhotoPage'))

/* Shared by both roles — each reads the signed-in role to know where its
   back arrow goes and which controls apply. */
const NotificationsPage = lazy(() => import('@/pages/settings/NotificationsPage'))
const GuidePage = lazy(() => import('@/pages/settings/GuidePage'))
const AppearancePage = lazy(() => import('@/pages/settings/AppearancePage'))
const PrivacyPage = lazy(() => import('@/pages/settings/PrivacyPage'))
const SharedLinksPage = lazy(() => import('@/pages/settings/SharedLinksPage'))
const AboutPage = lazy(() => import('@/pages/settings/AboutPage'))
const AdminPage = lazy(() => import('@/pages/admin/AdminPage'))

const loadTeacherDashboardPage = lazyPage(() => import('@/pages/teacher/TeacherDashboard'))
const loadTeacherDashboard = loadTeacherDashboardPage.load
const loadStudentsPage = lazyPage(() => import('@/pages/teacher/StudentsPage'))
const loadStudents = loadStudentsPage.load
const TeacherDashboard = loadTeacherDashboardPage.Page
const StudentsPage = loadStudentsPage.Page
const loadStudentDetailPage = lazyPage(() => import('@/pages/teacher/StudentDetailPage'))
const StudentDetailPage = loadStudentDetailPage.Page
const ResearchPage = lazy(() => import('@/pages/teacher/ResearchPage'))
const loadTeacherSettingsPage = lazyPage(() => import('@/pages/teacher/TeacherSettingsPage'))
const TeacherSettingsPage = loadTeacherSettingsPage.Page
const TeacherProfilePage = lazy(() => import('@/pages/teacher/TeacherProfilePage'))
const StudioSettingsPage = lazy(() => import('@/pages/teacher/StudioSettingsPage'))
const loadLeaguePlayerPage = lazyPage(() => import('@/pages/student/LeaguePlayerPage'))
const LeaguePlayerPage = loadLeaguePlayerPage.Page
const loadBadgesPage = lazyPage(() => import('@/pages/student/BadgesPage'))
const BadgesPage = loadBadgesPage.Page
const loadCalendarPage = lazyPage(() => import('@/pages/teacher/CalendarPage'))
const loadCalendar = loadCalendarPage.load
const CalendarPage = loadCalendarPage.Page
const loadReviewPage = lazyPage(() => import('@/pages/teacher/ReviewPage'))
const ReviewPage = loadReviewPage.Page
const loadFamiliesPage = lazyPage(() => import('@/pages/teacher/FamiliesPage'))
const FamiliesPage = loadFamiliesPage.Page
const loadReportsPage = lazyPage(() => import('@/pages/teacher/ReportsPage'))
const ReportsPage = loadReportsPage.Page
const loadTeacherMessagesPage = lazyPage(() => import('@/pages/teacher/MessagesPage'))
const TeacherMessagesPage = loadTeacherMessagesPage.Page
const MorePage = lazy(() => import('@/pages/teacher/MorePage'))

/**
 * The page being opened starts downloading straight away, alongside
 * signing in, rather than after it: a lazy page is otherwise only asked
 * for once the route renders, which waits for the sign-in check and the
 * profile — a second trip on a phone that the page itself did not need.
 */
const OPENING: [RegExp, () => Promise<unknown>][] = [
  [/^\/student\/?$/, loadStudentDashboard],
  [/^\/student\/practice\/?$/, loadPracticeLog],
  [/^\/student\/practice\/progress/, loadPracticeProgress],
  [/^\/student\/session/, loadSession],
  [/^\/student\/library/, loadLibrary],
  [/^\/student\/league\/./, loadLeaguePlayerPage.load],
  [/^\/student\/league/, loadLeague],
  [/^\/student\/friends\/?$/, loadFriendsPage.load],
  [/^\/student\/streak/, loadStreak],
  [/^\/student\/practice\/badges/, loadBadgesPage.load],
  [/^\/student\/studio\/messages/, loadStudioMessagesPage.load],
  [/^\/student\/studio/, loadStudio],
  [/^\/student\/settings\/?$/, loadSettings],
  [/^\/teacher\/?$/, loadTeacherDashboard],
  [/^\/teacher\/calendar/, loadCalendar],
  [/^\/teacher\/students\/./, loadStudentDetailPage.load],
  [/^\/teacher\/students/, loadStudents],
  [/^\/teacher\/review/, loadReviewPage.load],
  [/^\/teacher\/messages/, loadTeacherMessagesPage.load],
  [/^\/teacher\/reports/, loadReportsPage.load],
  [/^\/teacher\/families/, loadFamiliesPage.load],
  [/^\/teacher\/settings\/?$/, loadTeacherSettingsPage.load],
]
/**
 * Ready when the page being opened has its code — main.tsx waits on it
 * (briefly) before the first draw, so that page appears at once, with no
 * spinner in between.
 */
setOpeningPage(OPENING.find(([path]) => path.test(window.location.pathname))?.[1]().catch(() => {}) ?? Promise.resolve())

/**
 * The tabs you are likely to open next, fetched once the app has settled,
 * so switching to them shows the page at once instead of a spinner.
 *
 * One at a time, most likely first: fetched all together they shared the
 * connection, and the tab you actually tapped arrived later than if
 * nothing had been fetched at all. Not on a connection the person has
 * asked to keep light.
 */
const NEXT_TABS = {
  student: [
    loadPracticeLog, loadPracticeProgress, loadSession, loadLeague, loadStreak, loadLibrary, loadStudentDashboard, loadSettings, loadStudio,
    // One tap further in from the tabs above.
    loadLeaguePlayerPage.load, loadBadgesPage.load, loadStudioMessagesPage.load,
  ],
  teacher: [
    loadTeacherDashboard, loadStudents, loadCalendar, loadReviewPage.load,
    loadStudentDetailPage.load, loadTeacherMessagesPage.load, loadReportsPage.load, loadFamiliesPage.load, loadTeacherSettingsPage.load,
  ],
}
function usePrefetchTabs(role: 'student' | 'teacher' | undefined) {
  useEffect(() => {
    if (!role) return
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saveData) return
    let stopped = false
    const timer = setTimeout(async () => {
      for (const load of NEXT_TABS[role]) {
        if (stopped) return
        await load().catch(() => {})
      }
    }, 600)
    return () => { stopped = true; clearTimeout(timer) }
  }, [role])
}

function RouteLoading() {
  return (
    <div className="min-h-[100dvh] flex items-center justify-center" style={{ background: 'var(--clay-page)' }}>
      <div
        className="w-10 h-10 rounded-full animate-spin"
        style={{ border: '4px solid var(--clay-accent-soft)', borderTopColor: 'var(--clay-accent)' }}
      />
    </div>
  )
}

function DataProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth()
  useStudentData(profile?.role === 'student' ? profile?.uid : undefined)
  // Keeps the rolled-up copies current, and backfills one for anyone who
  // has practiced but never had a summary written.
  useSummarySync()
  useTeacherData(profile?.role === 'teacher' ? profile?.uid : undefined)
  // A roster row per student, and lesson lengths that follow the settings.
  useStudioUpkeep(profile?.role === 'teacher' ? profile?.uid : undefined)
  // Students see the studio's current name, not the one it had when they joined.
  useStudioNameSync()
  useLessonDaySync()
  // The weekly league follows the session log; students only.
  const child = !!profile?.child
  useLeagueSync(profile?.role === 'student' && !child ? profile?.uid : undefined, profile?.leagueOptOut, profile?.league?.roomId)
  // Friendships and duets, live; an invite link opened before signing up.
  useFriends(profile?.role === 'student' && !child ? profile?.uid : undefined)
  useThirteen()
  // Spends a freeze on a missed day and records a finished comeback.
  useStreakUpkeep(profile?.role === 'student' ? profile?.uid : undefined)
  usePrefetchTabs(profile?.role === 'student' || profile?.role === 'teacher' ? profile.role : undefined)
  // The iPhone app's widgets and the practice Live Activity.
  useStudentWidgets(profile?.role === 'student')
  useTeacherWidgets(profile?.role === 'teacher')
  useLiveActivity(profile?.role === 'student')
  // Reminders scheduled on the phone, and this device's push registration.
  useStudentReminders(profile?.role === 'student')
  useTeacherReminders(profile?.role === 'teacher')
  // Remembered for the sign-in screen's "Last signed in as" (an under-13 by their ID).
  const login = profile?.email || (child || profile?.turned13At ? profile?.friendCode : undefined)
  useEffect(() => {
    if (login) rememberLogin({ email: login, name: profile?.displayName, avatar: profile?.avatar, instrument: profile?.instrument })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [login, profile?.displayName, profile?.avatar, profile?.instrument])
  return (
    <>
      {children}
      {/* Global, so a take left over from a closed tab is picked up on any
          page — including the session page itself. */}
      <PendingUploads />
      {/* Global for the same reason: the first session, which the tour
          walks through, runs outside the main layout. */}
      <TourLayer />
      {/* The weekly league's result, the first time you open the app after
          your room's week has ended — from any page. */}
      <LeagueResultGate />
      {/* "You're in": a teacher accepted you, seen from any page. */}
      <StudioJoinedMoment />
      {/* A badge, the moment it is won, from any page. */}
      {profile?.role === 'student' && <BadgeMomentHost />}
      {/* A duet streak reaching 7, 30 or 100 days. */}
      {FRIENDS_ON && profile?.role === 'student' && <DuetMoment />}
      {/* The share window, opened from any celebration or page. */}
      <ShareHost />
      {/* The streak goal: the first commitment, and each one after. */}
      {profile?.role === 'student' && <Suspense fallback={null}><StreakGoalHost /></Suspense>}
    </>
  )
}

/**
 * The pages behind the tab bar, which AppLayout keeps mounted between
 * visits so switching tabs is immediate. The same elements as their
 * routes below, which still serve every other way of reaching them.
 */
const STUDENT_TAB_PAGES = {
  '/student': <StudentDashboard />,
  '/student/practice': <PracticeLogPage />,
  '/student/practice/progress': <PracticeProgressPage />,
  '/student/library': <LibraryPage />,
  '/student/league': <LeaguePage />,
  ...(FRIENDS_ON ? { '/student/friends': <FriendsPage /> } : {}),
  '/student/studio': <StudioPage />,
  '/student/settings': <SettingsPage />,
}
const TEACHER_TAB_PAGES = {
  '/teacher': <TeacherDashboard />,
  '/teacher/calendar': <CalendarPage />,
  '/teacher/students': <StudentsPage />,
  '/teacher/review': <ReviewPage />,
  '/teacher/more': <MorePage />,
}

/** Pages with other people in them, shut to an under-13. */
const WITH_OTHERS = /^\/student\/(friends|league|studio|settings\/(join|friends|privacy\/links))(\/|$)/
function Under13Door({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  return useChild() && WITH_OTHERS.test(pathname) ? <Navigate to="/student" replace /> : children
}

/**
 * A widget, a notification or the Live Activity opened the app at one of
 * its pages. When that is also what started the app, the link waits for
 * the sign-in, and for the front door to have sent them home: going
 * sooner, it would send them home over it.
 */
function useWidgetLinks() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user, loading, provisional } = useAuth()
  const [to, setTo] = useState<string | null>(null)
  useEffect(() => onWidgetLink((url) => setTo(routeForLink(url))), [])

  const atTheDoor = /^\/(start|login)?$/.test(pathname)
  const signedOut = !user && !loading && !provisional
  useEffect(() => {
    if (!to || (!signedOut && (!user || atTheDoor))) return
    setTo(null)
    if (!signedOut) navigate(to)
  }, [to, signedOut, user, atTheDoor, navigate])
}

function AppRoutes() {
  useAuthInit()
  useWidgetLinks()

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {/* The front door when signed out, and the first-run setup behind
          Get started. /signup stays for old links. */}
      <Route path="/start" element={<StartPage />} />
      <Route path="/start/setup" element={<BirthdayGate><SetupPage /></BirthdayGate>} />
      <Route path="/start/studio" element={<BirthdayGate><TeacherSetupPage /></BirthdayGate>} />
      {/* A share link's sharer, open to anyone. */}
      <Route path="/s/:slug/profile" element={<PublicProfilePage />} />
      <Route path="/signup" element={<Navigate to="/start" replace />} />
      {/* An under-13's parent, from an emailed link: approving, then their child's data. */}
      <Route path="/parent" element={<ParentPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      {/* A teacher's invitation. Public on purpose: the person it was sent
          to very often has no account yet, and the page is what tells them
          whose studio they are being asked into. */}
      <Route path="/join/:token" element={<JoinPage />} />
      {/* A friend's invite link — public for the same reason. */}
      {FRIENDS_ON && <Route path="/f/:code" element={<Suspense fallback={null}><FriendInvitePage /></Suspense>} />}

      {/*
        Every student page under one data layer. The full-screen ones
        (session, studio chat, assignments) render outside AppLayout, but
        they used to bring their own DataProvider: going from Today to a
        session tore the data down and built it again — re-downloading
        everything, and wiping the session's clock just after it started.
      */}
      {/* The owner's overview (api/admin/stats.js decides who may see it). */}
      <Route path="/admin" element={<ProtectedRoute><Suspense fallback={null}><AdminPage /></Suspense></ProtectedRoute>} />
      <Route element={
        <ProtectedRoute role="student">
          <DataProvider>
            <Under13Door><Outlet /></Under13Door>
          </DataProvider>
        </ProtectedRoute>
      }>
      {/* Full-screen practice session: outside AppLayout, no sidebar. */}
      <Route path="/student/session" element={<SessionPage />} />

      {/* What opened up on their 13th birthday. */}
      <Route path="/student/unlocked" element={<UnlockedPage />} />

      {/* The studio's chat and full assignment list: full-screen too, like
          any messaging app's conversation, so outside AppLayout. */}
      <Route path="/student/studio/messages" element={<StudioMessagesPage />} />
      <Route path="/student/studio/assignments" element={<StudioAssignmentsPage />} />
      {FRIENDS_ON && <Route path="/student/friends/:friend/chat" element={<Suspense fallback={null}><FriendChatPage /></Suspense>} />}

      <Route path="/student" element={<AppLayout tabs={STUDENT_TAB_PAGES} />}>
        <Route index element={<StudentDashboard />} />
        <Route path="practice" element={<PracticeLogPage />} />
        <Route path="library" element={<LibraryPage />} />
        {/* Progress lives inside Practice now; League took its tab,
            and with Friends on is a tab of that page. */}
        <Route path="practice/progress" element={<PracticeProgressPage />} />
        <Route path="practice/badges" element={<BadgesPage />} />
        <Route path="progress" element={<Navigate to="/student/practice/progress" replace />} />
        <Route path="league" element={FRIENDS_ON ? <Navigate to="/student/friends?tab=league" replace /> : <LeaguePage />} />
        <Route path="league/:uid" element={<LeaguePlayerPage />} />
        {FRIENDS_ON && <>
          <Route path="friends" element={<FriendsPage />} />
          <Route path="friends/:friend" element={<DuetPage />} />
          <Route path="settings/friends" element={<FriendsSettingsPage />} />
        </>}
        <Route path="streak" element={<StreakPage />} />
        <Route path="studio" element={<StudioPage />} />
        <Route path="settings" element={<SettingsPage />} />
        {/* Nested under settings on purpose: the Settings tab and the
            sidebar item match by prefix, so they stay lit while you are
            in here. */}
        <Route path="settings/join" element={<JoinStudioPage />} />
        <Route path="settings/profile" element={<ProfilePage />} />
        <Route path="settings/profile/photo" element={<ProfilePhotoPage />} />
        <Route path="settings/notifications" element={<NotificationsPage />} />
        <Route path="settings/appearance" element={<AppearancePage />} />
        <Route path="settings/guide" element={<GuidePage />} />
        <Route path="settings/privacy" element={<PrivacyPage />} />
        <Route path="settings/privacy/links" element={<SharedLinksPage />} />
        <Route path="settings/about" element={<AboutPage />} />

        {/* Retired routes — redirected so existing links and bookmarks
            keep working after the Library/Progress consolidation. */}
        <Route path="pieces" element={<Navigate to="/student/library" replace />} />
        <Route path="performances" element={<Navigate to="/student/library?tab=performances" replace />} />
        <Route path="goals" element={<Navigate to="/student/practice/progress" replace />} />
        <Route path="insights" element={<Navigate to="/student/practice/progress" replace />} />
        <Route path="analytics" element={<Navigate to="/student/practice/progress" replace />} />
        <Route path="reminders" element={<Navigate to="/student" replace />} />
      </Route>
      </Route>

      <Route path="/teacher" element={
        <ProtectedRoute role="teacher">
          <DataProvider>
            <AppLayout tabs={TEACHER_TAB_PAGES} />
          </DataProvider>
        </ProtectedRoute>
      }>
        <Route index element={<TeacherDashboard />} />
        <Route path="students" element={<StudentsPage />} />
        <Route path="students/:studentId" element={<StudentDetailPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="review" element={<ReviewPage />} />
        <Route path="families" element={<FamiliesPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="messages" element={<TeacherMessagesPage />} />
        <Route path="more" element={<MorePage />} />
        {/* The Schedule page became the calendar. */}
        <Route path="schedule" element={<Navigate to="/teacher/calendar" replace />} />
        <Route path="research" element={<ResearchPage />} />
        <Route path="settings" element={<TeacherSettingsPage />} />
        <Route path="settings/profile" element={<TeacherProfilePage />} />
        <Route path="settings/lessons" element={<StudioSettingsPage part="lessons" />} />
        {/* The same photo screen the student uses; it knows which Settings
            to send you back to from the signed-in role. */}
        <Route path="settings/profile/photo" element={<ProfilePhotoPage />} />
        <Route path="settings/notifications" element={<NotificationsPage />} />
        <Route path="settings/appearance" element={<AppearancePage />} />
        <Route path="settings/guide" element={<GuidePage />} />
        <Route path="settings/privacy" element={<PrivacyPage />} />
        <Route path="settings/privacy/links" element={<SharedLinksPage />} />
        <Route path="settings/about" element={<AboutPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/start" replace />} />
    </Routes>
  )
}

export default function App() {
  // Celebration sounds fire from effects, not clicks, so the audio context
  // has to be opened by the first gesture the app sees — whatever it is.
  useEffect(() => { armAudioContext() }, [])

  return (
    <BrowserRouter>
      {/* Plays out the launch screen index.html paints. */}
      <LaunchScreen />
      {/* Shown only while a screen's code is in flight, which on a warm
          cache is never. Matches the auth loader so a transition does not
          flash a different-looking spinner. */}
      <Suspense fallback={<RouteLoading />}>
        <AppRoutes />
      </Suspense>
      {/* Outside Suspense and outside the routes, so it is on the login
          screen too — which is exactly where the wrong backend bites. */}
      <BackendBadge />
    </BrowserRouter>
  )
}
