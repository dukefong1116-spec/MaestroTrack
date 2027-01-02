import WidgetKit
import SwiftUI
import ActivityKit
import AppIntents

// Femata's Home Screen and Lock Screen widgets, and the practice session's
// Live Activity (Lock Screen + Dynamic Island). The app writes the numbers
// (FemataShared / FemataSnapshot); everything here only reads them. How they
// look is in Scenes.swift, and the sky behind them in SkyNow.swift.

@main
struct FemataWidgetBundle: WidgetBundle {
    var body: some Widget {
        StreakWidget()
        LessonWidget()
        TasksWidget()
        TodayWidget()
        NextWidget()
        WeekWidget()
        CalendarWidget()
        PracticeLiveActivity()
    }
}

// MARK: - Timeline

struct FemataEntry: TimelineEntry {
    let date: Date
    let snapshot: FemataSnapshot?
}

struct FemataProvider: TimelineProvider {
    func placeholder(in context: Context) -> FemataEntry { FemataEntry(date: Date(), snapshot: .sample) }

    func getSnapshot(in context: Context, completion: @escaping (FemataEntry) -> Void) {
        completion(FemataEntry(date: Date(), snapshot: FemataSnapshot.load()?.asOf(Date()) ?? .sample))
    }

    /// A new sky every minute for the next hour and a half, each a hair from
    /// the last: widgets cannot redraw every second, but the sun moves less
    /// than a point a minute and iOS glides between them, so it never seems
    /// to jump. Then every ten minutes, in case iOS is late asking for more.
    func getTimeline(in context: Context, completion: @escaping (Timeline<FemataEntry>) -> Void) {
        let now = Date(), saved = FemataSnapshot.load()
        let minute = Date(timeIntervalSince1970: (now.timeIntervalSince1970 / 60).rounded(.down) * 60)
        var dates = [now] + (1...90).map { minute.addingTimeInterval(Double($0) * 60) }
        // The Lock Screen has no sky: only what changes its words.
        let plain = [.accessoryCircular, .accessoryRectangular, .accessoryInline].contains(context.family)
        if plain { dates = [now] + (1...6).map { minute.addingTimeInterval(Double($0) * 900) } }
        dates += (1...48).map { dates.last!.addingTimeInterval(Double($0) * 600) }
        // To the second: midnight, when today starts over, and each lesson's start and end.
        let until = dates.last!
        var exact = (saved?.agenda ?? []).flatMap { [$0.start, $0.end] }
        if let midnight = Calendar.current.nextDate(after: now, matching: DateComponents(hour: 0, minute: 0, second: 1), matchingPolicy: .nextTime) { exact.append(midnight) }
        dates += exact.filter { $0 > now && $0 < until }
        completion(Timeline(entries: Array(Set(dates)).sorted().map { FemataEntry(date: $0, snapshot: saved?.asOf($0)) }, policy: .after(minute.addingTimeInterval(90 * 60))))
    }
}

extension FemataSnapshot {
    static var sample: FemataSnapshot {
        let six = Calendar.current.date(bySettingHour: 18, minute: 0, second: 0, of: Date()) ?? Date()
        return FemataSnapshot(role: "student", day: dayString(), name: "Kai", streak: 12, todayLit: false, todayMinutes: 12, goalMinutes: 30, week: [true, true, true, true, true, true, false], todayIndex: 4, streakGoal: 14, streakMin: 20, frozen: nil, nextLessonTitle: nil, nextLessonStart: nil, toReview: 0,
            agenda: [AgendaItem(title: "Ms. Rivera", start: six.addingTimeInterval(86400), minutes: 45)],
            weekMinutes: [28, 35, 20, 41, 12, 0, 0], tasksLeft: 2, taskDue: six.addingTimeInterval(3 * 86400), nextPiece: NextPiece(id: "", title: "Clair de Lune", composer: "Debussy"))
    }

    var isTeacher: Bool { role == "teacher" }
    var minutesLeft: Int { max(0, goalMinutes - todayMinutes) }
    var goalDone: Bool { todayLit && todayMinutes >= goalMinutes }
    /// The streak is held by a freeze: not lit today, but not lost.
    var isFrozen: Bool { frozen == true && !todayLit }
    /// What is left today to keep the streak.
    var streakLeft: String {
        let left = (streakMin ?? 10) - todayMinutes
        return left > 0 ? "\(left) min to go" : "Practice today"
    }

    /// Lessons not over yet, and the next to begin.
    func ahead(_ now: Date) -> [AgendaItem] { (agenda ?? []).filter { $0.end > now } }
    func next(_ now: Date) -> AgendaItem? { (agenda ?? []).first { $0.start > now } }
    /// The teacher's lessons (events left out) on one day.
    func lessons(on day: Date) -> [AgendaItem] { (agenda ?? []).filter { $0.event != true && Calendar.current.isDate($0.start, inSameDayAs: day) } }
}

// MARK: - Words for dates

/// "3:45": the time as this phone writes it, without AM or PM.
private func clock(_ d: Date) -> String { d.formatted(.dateTime.hour(.defaultDigits(amPM: .omitted)).minute()) }
private func daysAway(_ d: Date, from now: Date) -> Int {
    let cal = Calendar.current
    return cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: d)).day ?? 0
}
private func dayName(_ d: Date, from now: Date) -> String {
    switch daysAway(d, from: now) {
    case 0: return "Today"
    case 1: return "Tomorrow"
    case 2...6: return d.formatted(.dateTime.weekday(.wide))
    default: return d.formatted(.dateTime.month(.abbreviated).day())
    }
}
private func lessonLabel(_ d: Date, from now: Date) -> String {
    switch daysAway(d, from: now) {
    case 0: return "Next lesson"
    case 1: return "Lesson tomorrow"
    default: return "Lesson \(dayName(d, from: now))"
    }
}
private func count(_ n: Int, _ one: String, _ many: String) -> String { "\(n) \(n == 1 ? one : many)" }

// MARK: - Who is signed in decides what shows
//
// iOS lists an app's widgets the same for everyone, so each widget draws
// for whoever is signed in: a student's streak and day, a teacher's next
// lesson and studio. Signing in as someone else switches them over (the
// app rewrites the snapshot and reloads every timeline); signing out
// clears them.

private func page(_ path: String) -> URL? {
    var c = URLComponents()
    c.scheme = "femata"; c.host = "go"; c.queryItems = [URLQueryItem(name: "to", value: path)]
    return c.url
}
private func homeURL(_ s: FemataSnapshot?) -> URL? { URL(string: s?.isTeacher == true ? "femata://teacher" : "femata://student") }
private func lessonURL(_ s: FemataSnapshot?) -> URL? { s?.isTeacher == true ? URL(string: "femata://calendar") : page("/student/studio") }

/// Nobody signed in, or the app not opened since there was something new to show.
struct OpenFemata: View {
    let date: Date
    var medium = false
    var words = "to get started"
    var body: some View {
        if medium { MediumScene(place: .lavender, date: date, face: "FemataHappy", title: "Open Femata", below: words, hillText: "Femata") }
        else {
            Scene(place: .lavender, board: .small, date: date, face: "FemataHappy", hill: 46) { _ in
                VStack(alignment: .leading, spacing: 0) { line("Open", 22, .bold, max: 90); line("Femata", 22, .bold, max: 90) }.offset(x: 16, y: 13)
            } ground: { _ in line(words, 13, max: 126).offset(x: 16, y: 129) }
        }
    }
}

// MARK: - Streak (small + Lock Screen). Teachers: the next lesson

struct StreakWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FemataStreak", provider: FemataProvider()) { entry in
            StreakView(entry: entry).widgetURL(entry.snapshot?.isTeacher == true ? URL(string: "femata://calendar") : homeURL(entry.snapshot))
        }
        .configurationDisplayName("Streak")
        .description("Your streak, or your next lesson if you teach.")
        .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular, .accessoryInline])
        .contentMarginsDisabled()
    }
}

struct StreakView: View {
    @Environment(\.widgetFamily) var family
    let entry: FemataEntry

    var body: some View {
        if family == .systemSmall {
            if let s = entry.snapshot {
                if s.isTeacher { LessonView(entry: entry) } else { streak(s) }
            } else { OpenFemata(date: entry.date) }
        } else {
            LockView(family: family, entry: entry).containerBackground(.clear, for: .widget)
        }
    }

    @ViewBuilder private func streak(_ s: FemataSnapshot) -> some View {
        if s.isFrozen { SmallScene(place: .snow, date: entry.date, face: "FemataCool", number: "\(s.streak)", label: "day streak", ground: "Streak frozen") }
        else if s.todayLit { SmallScene(place: .noon, date: entry.date, face: "FemataProud", number: "\(s.streak)", label: "day streak", ground: "Done today") }
        else if s.todayMinutes > 0 { SmallScene(place: .morning, date: entry.date, face: "FemataHappy", number: "\(s.streak)", label: "day streak", ground: s.streakLeft) }
        else { SmallScene(place: .lavender, date: entry.date, face: "FemataSleepy", number: "\(s.streak)", label: "day streak", ground: s.streak > 0 ? s.streakLeft : "Start one today") }
    }
}

/// iOS draws these in one color over the wallpaper. Anyone can see a locked
/// phone, so students are first names only here.
struct LockView: View {
    let family: WidgetFamily
    let entry: FemataEntry

    var body: some View {
        if let s = entry.snapshot {
            if s.isTeacher { teacher(s) } else { student(s) }
        } else {
            switch family {
            case .accessoryCircular: ZStack { AccessoryWidgetBackground(); Image(systemName: "music.note") }
            default: Text("Open Femata")
            }
        }
    }

    @ViewBuilder private func student(_ s: FemataSnapshot) -> some View {
        let left = s.isFrozen ? "Frozen, practice to thaw" : s.goalDone ? "Goal done today" : s.goalMinutes > 0 ? "\(s.minutesLeft) min to go today" : "\(s.todayMinutes) min today"
        let part = s.goalMinutes > 0 ? min(1, Double(s.todayMinutes) / Double(s.goalMinutes)) : (s.todayLit ? 1 : 0)
        switch family {
        case .accessoryCircular:
            Gauge(value: part) { Image(systemName: s.isFrozen ? "snowflake" : "flame.fill") } currentValueLabel: { Text("\(s.streak)").fontWeight(.semibold) }
                .gaugeStyle(.accessoryCircular)
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Label("\(s.streak) day streak", systemImage: s.isFrozen ? "snowflake" : "flame.fill").font(.system(size: 15, weight: .semibold)).lineLimit(1)
                Text(left).font(.system(size: 14)).opacity(0.8).lineLimit(1).minimumScaleFactor(0.8)
                ProgressView(value: part).padding(.top, 2)
            }.frame(maxWidth: .infinity, alignment: .leading)
        default:
            Label("\(s.streak) days, \(left.prefix(1).lowercased() + left.dropFirst())", systemImage: s.isFrozen ? "snowflake" : "flame.fill")
        }
    }

    @ViewBuilder private func teacher(_ s: FemataSnapshot) -> some View {
        let next = s.next(entry.date), who = next.map { $0.lockTitle ?? "Lesson" }
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 0) { Image(systemName: "waveform").font(.system(size: 15, weight: .semibold)); Text("\(s.toReview)").font(.system(size: 22, weight: .semibold)).minimumScaleFactor(0.6) }.padding(6)
            }
            .accessibilityLabel(count(s.toReview, "recording to review", "recordings to review"))
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Label(next.map { lessonLabel($0.start, from: entry.date) } ?? "Next lesson", systemImage: "calendar").font(.system(size: 14)).opacity(0.8).lineLimit(1).minimumScaleFactor(0.8)
                Text(next?.start.formatted(date: .omitted, time: .shortened) ?? "Nothing booked").font(.system(size: 20, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
                if let who { Text(who).font(.system(size: 15, weight: .medium)).lineLimit(1) }
            }.frame(maxWidth: .infinity, alignment: .leading)
        default:
            Label(next.map { "\(daysAway($0.start, from: entry.date) == 0 ? "" : dayName($0.start, from: entry.date) + " ")\(clock($0.start)) \(who ?? "")" } ?? "Nothing booked", systemImage: "calendar")
        }
    }
}

// MARK: - Next lesson (small)

struct LessonWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FemataLesson", provider: FemataProvider()) { entry in
            LessonView(entry: entry).widgetURL(lessonURL(entry.snapshot))
        }
        .configurationDisplayName("Next lesson")
        .description("When your next lesson is, and who with.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

struct LessonView: View {
    let entry: FemataEntry
    var body: some View {
        if let s = entry.snapshot {
            if let n = s.next(entry.date) {
                SmallScene(place: .meadow, date: entry.date, face: "FemataHappy", label: lessonLabel(n.start, from: entry.date), time: clock(n.start), ground: n.title)
            } else {
                SmallScene(place: .lavender, date: entry.date, face: "FemataSleepy", label: "Next lesson", time: "None", ground: "Enjoy your day")
            }
        } else { OpenFemata(date: entry.date) }
    }
}

// MARK: - Assignments (small). Teachers: to review

struct TasksWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FemataTasks", provider: FemataProvider()) { entry in
            TasksView(entry: entry).widgetURL(entry.snapshot?.isTeacher == true ? URL(string: "femata://review") : page("/student/studio/assignments"))
        }
        .configurationDisplayName("Assignments")
        .description("Assignments to do, or recordings to review if you teach.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

struct TasksView: View {
    let entry: FemataEntry
    private func due(_ d: Date?) -> String {
        guard let d else { return "No due date" }
        switch daysAway(d, from: entry.date) {
        case ..<0: return "Overdue"
        case 0: return "Due today"
        case 1: return "Due tomorrow"
        default: return "Due \(dayName(d, from: entry.date))"
        }
    }
    var body: some View {
        if let s = entry.snapshot {
            let n = s.isTeacher ? s.toReview : s.tasksLeft ?? 0
            SmallScene(place: n == 0 ? .noon : .rose, date: entry.date, face: n == 0 ? "FemataCool" : s.isTeacher ? "FemataHappy" : "FemataWink", number: "\(n)", label: s.isTeacher ? "to review" : "to do",
                       ground: n == 0 ? "All caught up" : s.isTeacher ? (n == 1 ? "Recording" : "Recordings") : due(s.taskDue))
        } else { OpenFemata(date: entry.date) }
    }
}

// MARK: - Today (medium)

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FemataToday", provider: FemataProvider()) { entry in
            TodayView(entry: entry).widgetURL(entry.snapshot?.isTeacher == true ? URL(string: "femata://calendar") : homeURL(entry.snapshot))
        }
        .configurationDisplayName("Today")
        .description("Today's goal, or today's lessons if you teach.")
        .supportedFamilies([.systemMedium])
        .contentMarginsDisabled()
    }
}

struct TodayView: View {
    let entry: FemataEntry
    var body: some View {
        if let s = entry.snapshot {
            if s.isTeacher { teacher(s) } else { student(s) }
        } else { OpenFemata(date: entry.date, medium: true) }
    }

    @ViewBuilder private func student(_ s: FemataSnapshot) -> some View {
        let sub = s.goalMinutes > 0 ? "\(s.todayMinutes) of \(s.goalMinutes) min today" : "\(s.todayMinutes) min today"
        if s.goalDone {
            MediumScene(place: .noon, date: entry.date, face: "FemataProud", title: "Goal done", below: sub, hillText: "See you tomorrow")
        } else if s.isFrozen {
            start(.snow, "FemataCool", "Streak frozen", "Practice to thaw it", "Start")
        } else if s.todayMinutes > 0 {
            start(.morning, "FemataHappy", "\(s.minutesLeft) min to go", sub, "Keep going")
        } else {
            start(.lavender, "FemataSleepy", "Ready to practice?", sub, "Start")
        }
    }
    private func start(_ place: Place, _ face: String, _ title: String, _ sub: String, _ button: String) -> some View {
        MediumScene(place: place, date: entry.date, face: face, title: title, below: sub) { c in
            Link(destination: URL(string: "femata://session")!) { PlayLabel(text: button, color: c) }.offset(x: 18, y: 113)
        }
    }

    @ViewBuilder private func teacher(_ s: FemataSnapshot) -> some View {
        let now = entry.date, all = s.lessons(on: now), done = all.filter { $0.end <= now }.count
        let next = all.first { $0.start > now }, later = (s.agenda ?? []).first { $0.event != true && daysAway($0.start, from: now) > 0 }
        let after = later.map { daysAway($0.start, from: now) == 1 ? "Tomorrow starts at \(clock($0.start))" : "Next lesson \(dayName($0.start, from: now))" } ?? "Nothing booked yet"
        if all.isEmpty {
            MediumScene(place: .lavender, date: now, face: "FemataSleepy", title: "No lessons today", below: "Enjoy your day", hillText: after)
        } else if done == all.count {
            MediumScene(place: .lavender, date: now, face: "FemataProud", title: "All done today", below: "You taught \(count(done, "lesson", "lessons"))", hillText: after)
        } else {
            let on = all.first { $0.start <= now && $0.end > now }
            let sub = next.map { done == 0 && on == nil ? "First one at \(clock($0.start))" : done == 0 ? "Next at \(clock($0.start))" : "\(done) done, next at \(clock($0.start))" } ?? (all.count == 1 ? "On now" : "\(done) done, last one now")
            MediumScene(place: done == 0 ? .sea : .morning, date: now, face: "FemataHappy", title: "\(count(all.count, "lesson", "lessons")) today", below: sub, hillText: (next ?? on)?.title ?? "")
        }
    }
}

// MARK: - Practice next (medium). Teachers: who practiced today

struct NextWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FemataNext", provider: FemataProvider()) { entry in
            NextView(entry: entry).widgetURL(url(entry.snapshot))
        }
        .configurationDisplayName("Practice next")
        .description("A piece to practice next, or who practiced today if you teach.")
        .supportedFamilies([.systemMedium])
        .contentMarginsDisabled()
    }
    private func url(_ s: FemataSnapshot?) -> URL? {
        guard let s else { return homeURL(nil) }
        if s.isTeacher { return page("/teacher/students") }
        return page(s.nextPiece.map { "/student/session?piece=\($0.id)" } ?? "/student/library")
    }
}

struct NextView: View {
    let entry: FemataEntry
    var body: some View {
        if let s = entry.snapshot {
            if s.isTeacher { teacher(s) } else if let p = s.nextPiece {
                MediumScene(place: .rose, date: entry.date, face: "FemataWink", above: "Practice next", title: p.title, below: p.composer) { c in PlayLabel(text: "Play", color: c).offset(x: 18, y: 113) }
            } else {
                MediumScene(place: .rose, date: entry.date, face: "FemataWink", above: "Practice next", title: "Add a piece", below: "It will show up here", hillText: "Open your Library")
            }
        } else { OpenFemata(date: entry.date, medium: true) }
    }

    @ViewBuilder private func teacher(_ s: FemataSnapshot) -> some View {
        if (s.students ?? 0) == 0, s.practicedAt != nil {
            MediumScene(place: .noon, date: entry.date, face: "FemataHappy", title: "No students yet", below: "Invite them to Femata", hillText: "Open your studio")
        } else if let who = s.practiced, let at = s.practicedAt {
            // True when the app last looked, and it says so.
            MediumScene(place: .noon, date: entry.date, face: who.isEmpty ? "FemataHappy" : "FemataExcited", title: "\(who.count) of \(s.students ?? who.count)", titleSize: 34, below: "practiced, as of \(clock(at))", hillText: names(who))
        } else {
            MediumScene(place: .noon, date: entry.date, face: "FemataHappy", title: "Who practiced?", below: "Open Femata to see today", hillText: "Your students")
        }
    }
    private func names(_ n: [String]) -> String {
        switch n.count {
        case 0: return "Nobody yet today"
        case 1: return n[0]
        case 2: return "\(n[0]) and \(n[1])"
        case 3: return "\(n[0]), \(n[1]) and \(n[2])"
        default: return "\(n[0]), \(n[1]) and \(n.count - 2) more"
        }
    }
}

// MARK: - This week (medium)

struct WeekWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FemataWeek", provider: FemataProvider()) { entry in
            WeekView(entry: entry).widgetURL(entry.snapshot?.isTeacher == true ? URL(string: "femata://calendar") : page("/student/practice/progress"))
        }
        .configurationDisplayName("This week")
        .description("Minutes practiced each day, or lessons each day if you teach.")
        .supportedFamilies([.systemMedium])
        .contentMarginsDisabled()
    }
}

struct WeekView: View {
    let entry: FemataEntry
    var body: some View {
        if let s = entry.snapshot {
            let cal = Calendar.current, today = (cal.component(.weekday, from: entry.date) + 5) % 7
            if s.isTeacher {
                let n = (0..<7).map { i in cal.date(byAdding: .day, value: i - today, to: entry.date).map { s.lessons(on: $0).count } ?? 0 }
                let all = n.reduce(0, +)
                WeekScene(date: entry.date, total: all, unit: all == 1 ? "lesson" : "lessons", values: n, today: today, fadePast: true)
            } else {
                let n = s.weekMinutes ?? [], all = n.reduce(0, +)
                WeekScene(date: entry.date, total: all, unit: all == 1 ? "minute" : "minutes", values: n, today: today)
            }
        } else { OpenFemata(date: entry.date, medium: true) }
    }
}

// MARK: - Lessons (medium + large): the ones coming up

struct CalendarWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FemataCalendar", provider: FemataProvider()) { entry in
            AgendaView(entry: entry).widgetURL(lessonURL(entry.snapshot))
        }
        .configurationDisplayName("Lessons")
        .description("The lessons coming up, your studio's or your own.")
        .supportedFamilies([.systemMedium, .systemLarge])
        .contentMarginsDisabled()
    }
}

struct AgendaView: View {
    @Environment(\.widgetFamily) var family
    let entry: FemataEntry

    var body: some View {
        if family == .systemMedium { medium } else { large }
    }

    @ViewBuilder private var medium: some View {
        if let s = entry.snapshot {
            let n = s.next(entry.date)
            let hill = s.isTeacher ? (s.toReview == 0 ? "Nothing to review" : "\(count(s.toReview, "recording", "recordings")) to review") : n.map { "\($0.minutes) min" } ?? "Enjoy your day"
            if let n {
                MediumScene(place: .meadow, date: entry.date, face: "FemataHappy", above: lessonLabel(n.start, from: entry.date), title: clock(n.start), titleSize: 34, below: n.title, hillText: hill)
            } else {
                MediumScene(place: .lavender, date: entry.date, face: "FemataSleepy", above: "Next lesson", title: "None", titleSize: 34, hillText: hill)
            }
        } else { OpenFemata(date: entry.date, medium: true) }
    }

    private var large: some View {
        let now = entry.date, s = entry.snapshot, items = s?.ahead(now) ?? []
        let today = items.filter { daysAway($0.start, from: now) == 0 }
        // A teacher's day while there is some of it left; otherwise whatever is next.
        let day = s?.isTeacher == true && !today.isEmpty
        let rows = (day ? today : items).prefix(4).map { i in
            ListScene.Row(title: i.title, detail: day ? [i.detail, "\(i.minutes) min"].compactMap { $0 }.joined(separator: ", ") : "\(dayName(i.start, from: now)), \(i.minutes) min", time: clock(i.start))
        }
        let full = now.formatted(.dateTime.weekday(.wide).month(.wide).day())
        return ListScene(date: now, above: s == nil ? "Femata" : full,
                         title: s == nil ? "Open Femata" : day ? "\(count(today.count, "lesson", "lessons")) left" : items.isEmpty ? "No lessons" : "Coming up",
                         face: items.isEmpty && s != nil ? "FemataCool" : "FemataHappy", rows: Array(rows),
                         empty: s == nil ? "Your lessons will show here" : "Nothing in the next two weeks")
    }
}

// MARK: - Live Activity

struct PracticeLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: PracticeActivityAttributes.self) { context in
            LiveLockScreen(state: context.state)
                .activityBackgroundTint(RGB(0x17143F).color)
                .activitySystemActionForegroundColor(.white)
                .widgetURL(URL(string: "femata://session"))
        } dynamicIsland: { context in
            let s = context.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(face(s)).resizable().scaledToFit().frame(width: 46).padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Clock(state: s, size: 24).frame(width: 96, alignment: .trailing).padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 10) {
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(s.doneMinutes != nil ? "Saved. Nice work!" : s.category.isEmpty ? "Practicing" : s.category).font(.system(size: 12, weight: .semibold)).foregroundStyle(.secondary)
                                Text(s.piece.isEmpty ? "Practice" : s.piece).font(.system(size: 16, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.85)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            if s.doneMinutes == nil { Controls(state: s, size: 38) }
                        }
                        GoalBar(state: s)
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                Image(face(s)).resizable().scaledToFit().frame(width: 24)
            } compactTrailing: {
                Clock(state: s, size: 13).frame(maxWidth: 62)
            } minimal: {
                Image(face(s)).resizable().scaledToFit().frame(width: 20)
            }
            .widgetURL(URL(string: "femata://session"))
            .keylineTint(RGB(0x3DB5F5).color)
        }
    }
}

private func face(_ s: PracticeActivityAttributes.ContentState) -> String {
    if s.doneMinutes != nil { return "FemataProud" }
    return s.pausedElapsed != nil ? "FemataSleepy" : "FemataFocused"
}

private func clockText(_ seconds: Double) -> String {
    let t = Int(seconds)
    return t >= 3600 ? String(format: "%d:%02d:%02d", t / 3600, (t / 60) % 60, t % 60) : String(format: "%d:%02d", t / 60, t % 60)
}

/// Counts up on its own while running; stands still while paused.
struct Clock: View {
    let state: PracticeActivityAttributes.ContentState
    let size: CGFloat
    var leading = false
    var body: some View {
        Group {
            if let done = state.doneMinutes {
                Text("+\(done) min").foregroundStyle(Color(red: 1, green: 0.95, blue: 0.80))
            } else if let paused = state.pausedElapsed {
                Text(clockText(paused)).foregroundStyle(Color(red: 1, green: 0.95, blue: 0.80))
            } else {
                // Up to 9:59:59: "mm:ss" under an hour (showsHours false),
                // then "h:mm:ss" — never wider than 7 characters. An hour's
                // range stopped the clock at 59:59.
                Text(timerInterval: state.startedAt...state.startedAt.addingTimeInterval(10 * 3600 - 1), countsDown: false, showsHours: false)
                    .foregroundStyle(.white)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
        }
        .font(.system(size: size, weight: .semibold))
        .monospacedDigit()
        .multilineTextAlignment(leading ? .leading : .trailing)
    }
}

/// Today's goal, filling as the session runs.
struct GoalBar: View {
    let state: PracticeActivityAttributes.ContentState
    var body: some View {
        let goal = Double(max(1, state.goalMinutes)) * 60
        let before = Double(state.todayMinutesBefore) * 60
        Group {
            if let paused = state.pausedElapsed ?? state.doneMinutes.map({ Double($0) * 60 }) {
                ProgressView(value: min(goal, before + paused), total: goal)
            } else if before >= goal {
                ProgressView(value: 1, total: 1)
            } else {
                ProgressView(timerInterval: state.startedAt.addingTimeInterval(-before)...state.startedAt.addingTimeInterval(goal - before), countsDown: false) {
                    EmptyView()
                } currentValueLabel: {
                    EmptyView()
                }
            }
        }
        .tint(.white)
    }
}

/// Pause or carry on, and finish.
struct Controls: View {
    let state: PracticeActivityAttributes.ContentState
    var size: CGFloat = 44
    var body: some View {
        HStack(spacing: 10) {
            if state.pausedElapsed != nil {
                Button(intent: ResumePracticeIntent()) { round("play.fill", .white, .white.opacity(0.2)) }.accessibilityLabel("Resume")
            } else {
                Button(intent: PausePracticeIntent()) { round("pause.fill", .white, .white.opacity(0.2)) }.accessibilityLabel("Pause")
            }
            Link(destination: URL(string: "femata://session?finish=1")!) { round("checkmark", RGB(0x33297D).color, .white) }.accessibilityLabel("Finish")
        }
        .buttonStyle(.plain)
    }
    private func round(_ icon: String, _ color: Color, _ back: Color) -> some View {
        Circle().fill(back).frame(width: size, height: size).overlay { Image(systemName: icon).font(.system(size: size * 0.4, weight: .bold)).foregroundStyle(color) }
    }
}

struct LiveLockScreen: View {
    let state: PracticeActivityAttributes.ContentState
    private var label: String {
        if state.doneMinutes != nil { return "Session saved" }
        if state.pausedElapsed != nil { return "Paused" }
        return [state.piece, state.category].first { !$0.isEmpty } ?? "Practicing"
    }
    var body: some View {
        VStack(spacing: 12) {
            HStack(spacing: 12) {
                FemataFace(name: face(state)).frame(width: 64)
                VStack(alignment: .leading, spacing: 0) {
                    Text(label).font(.system(size: 14, weight: .medium)).opacity(0.8).lineLimit(1)
                    Clock(state: state, size: 31, leading: true).frame(maxWidth: .infinity, alignment: .leading)
                }
                if state.doneMinutes == nil { Controls(state: state) }
            }
            GoalBar(state: state)
        }
        .padding(.horizontal, 18).padding(.vertical, 14)
        .foregroundStyle(.white)
        .background {
            GeometryReader { g in
                LinearGradient(colors: [RGB(0x17143F).color, RGB(0x46388F).color], startPoint: .top, endPoint: .bottom)
                Ellipse().fill(RGB(0x110E31).color).frame(width: g.size.width * 1.9, height: g.size.width * 0.6).position(x: g.size.width * 0.68, y: g.size.height * 0.56 + g.size.width * 0.3)
            }
        }
    }
}
