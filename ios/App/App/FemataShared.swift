import Foundation
#if canImport(ActivityKit)
import ActivityKit
#endif
#if canImport(AppIntents)
import AppIntents
#endif

/// Shared between the app and the FemataWidgets extension (the file is in
/// both targets): where the app leaves numbers for the widgets, and what a
/// practice session's Live Activity carries.
enum FemataShared {
    static let group = "group.com.femataus.app"
    static let snapshotKey = "femata.snapshot"
    static let pendingKey = "femata.pendingSessionActions"

    static var defaults: UserDefaults? { UserDefaults(suiteName: group) }

    /// Something done on the Live Activity (Pause, Resume) for the app to
    /// catch up on when it next runs.
    static func addPending(_ action: String) {
        guard let d = defaults else { return }
        var list = d.stringArray(forKey: pendingKey) ?? []
        list.append(action)
        d.set(list, forKey: pendingKey)
    }

    static func takePending() -> [String] {
        guard let d = defaults else { return [] }
        let list = d.stringArray(forKey: pendingKey) ?? []
        d.removeObject(forKey: pendingKey)
        return list
    }
}

/// What the widgets show. Written by the app whenever it changes.
struct FemataSnapshot: Codable {
    var role: String            // "student" or "teacher"
    var day: String             // the local day these numbers were for, yyyy-MM-dd
    var name: String
    // student
    var streak: Int
    var todayLit: Bool
    var todayMinutes: Int
    var goalMinutes: Int
    var week: [Bool]            // Monday … Sunday, practiced
    var todayIndex: Int         // 0 = Monday
    var streakGoal: Int
    /// Minutes a day that keep the streak, as the student set it.
    var streakMin: Int?
    /// The streak is held by a freeze: not lit today, but not lost.
    var frozen: Bool?
    // teacher
    var nextLessonTitle: String?
    var nextLessonStart: Date?
    var toReview: Int
    /// Lessons, soonest first: a student's own coming ones, or the
    /// teacher's from Monday of this week on.
    var agenda: [AgendaItem]?
    /// Monday … Sunday, minutes practiced.
    var weekMinutes: [Int]?
    /// Assignments waiting for the student, and when the first is due.
    var tasksLeft: Int?
    var taskDue: Date?
    /// What to practice next.
    var nextPiece: NextPiece?
    /// The teacher's students on the app, who had practiced today, and when that was checked.
    var students: Int?
    var practiced: [String]?
    var practicedAt: Date?

    struct AgendaItem: Codable, Hashable {
        var title: String
        var start: Date
        var minutes: Int
        /// The title with first names only, for the Lock Screen.
        var lockTitle: String?
        /// The instrument.
        var detail: String?
        /// An event with no students: on the calendar, but not a lesson to count.
        var event: Bool?

        var end: Date { start.addingTimeInterval(Double(minutes) * 60) }
    }

    struct NextPiece: Codable, Hashable {
        var id: String
        var title: String
        var composer: String?
    }

    static func load() -> FemataSnapshot? {
        guard let data = FemataShared.defaults?.data(forKey: FemataShared.snapshotKey) else { return nil }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .millisecondsSince1970
        return try? decoder.decode(FemataSnapshot.self, from: data)
    }

    static func dayString(_ date: Date = Date()) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }

    /// The same numbers, carried past midnight: a new day has nothing
    /// practiced yet, and the week strip moves on.
    func asOf(_ date: Date) -> FemataSnapshot {
        let today = FemataSnapshot.dayString(date)
        guard today != day else { return self }
        var s = self
        s.day = today
        s.todayLit = false
        s.todayMinutes = 0
        let weekday = (Calendar(identifier: .gregorian).component(.weekday, from: date) + 5) % 7 // Monday = 0
        // A new week, even when the app was last open on this weekday or an earlier one.
        let monday = Calendar.current.startOfDay(for: date).addingTimeInterval(Double(-weekday) * 86400)
        if weekday < s.todayIndex || day < FemataSnapshot.dayString(monday.addingTimeInterval(7200)) {
            s.week = Array(repeating: false, count: 7)
            s.weekMinutes = s.weekMinutes.map { _ in Array(repeating: 0, count: 7) }
        }
        if weekday < s.week.count { s.week[weekday] = false }
        // Who practiced was true of that day only.
        s.practiced = nil
        s.practicedAt = nil
        s.todayIndex = weekday
        return s
    }
}

#if canImport(ActivityKit)
/// A practice session, live on the Lock Screen and in the Dynamic Island.
@available(iOS 16.1, *)
struct PracticeActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        /// When the clock would have started had it never been paused, so
        /// the system can count up on its own.
        var startedAt: Date
        /// Set while paused: the seconds on the clock.
        var pausedElapsed: Double?
        var category: String
        var piece: String
        var todayMinutesBefore: Int
        var goalMinutes: Int
        /// The session was saved: a moment of celebration, then it goes.
        var doneMinutes: Int?
    }
}
#endif

#if canImport(AppIntents) && canImport(ActivityKit)
/// Pause from the Dynamic Island or Lock Screen, without opening the app.
@available(iOS 17.0, *)
struct PausePracticeIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Pause practice"
    init() {}
    func perform() async throws -> some IntentResult {
        for activity in Activity<PracticeActivityAttributes>.activities {
            var state = activity.content.state
            if state.pausedElapsed == nil { state.pausedElapsed = max(0, Date().timeIntervalSince(state.startedAt)) }
            await activity.update(ActivityContent(state: state, staleDate: nil))
        }
        FemataShared.addPending("pause")
        return .result()
    }
}

/// Carry on from the Dynamic Island or Lock Screen.
@available(iOS 17.0, *)
struct ResumePracticeIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Resume practice"
    init() {}
    func perform() async throws -> some IntentResult {
        for activity in Activity<PracticeActivityAttributes>.activities {
            var state = activity.content.state
            if let paused = state.pausedElapsed {
                state.startedAt = Date().addingTimeInterval(-paused)
                state.pausedElapsed = nil
            }
            await activity.update(ActivityContent(state: state, staleDate: nil))
        }
        FemataShared.addPending("resume")
        return .result()
    }
}
#endif
