import WidgetKit
import SwiftUI

// The look of every Femata widget: one sky, one hill, the real sun or moon,
// Femata, and only the words you need, in Apple's own type.

// MARK: - The backdrop

/// Small, medium and large are drawn at these sizes and scaled to fit the phone.
enum Board {
    case small, medium, large
    var size: CGSize { switch self { case .small: return CGSize(width: 158, height: 158); case .medium: return CGSize(width: 338, height: 158); case .large: return CGSize(width: 338, height: 354) } }

    /// The sun's and moon's way across: in from the left below the words, high
    /// in the clear at midday, and down behind Femata on the right.
    func spot(up: Double, across: Double, hill: CGFloat) -> CGPoint {
        let (a, mid, b): (Double, Double, Double) = self == .small ? (20, 131, 150) : (104, 238, 326)
        let x = across < 0 ? mid + (mid - a) * across : mid + (b - mid) * across
        let high = up > 0 ? { s in 1.6 * s / (1 + 0.6 * s) }(sin(up * .pi / 180)) : up / 26
        let top: Double = self == .small ? 27 : 29
        let line = Double(ridge(x, hill))
        // Never up into the words: it climbs once it is past them.
        let words: Double = self == .small ? 91 : 84
        let ceiling = words + (top - words) * ease(self == .small ? 106 : 192, mid, x)
        return CGPoint(x: x, y: max(line + 4 - (line + 4 - top) * high, min(ceiling, line + 4 - 30 * high)))
    }
    /// The top of the hill at x.
    func ridge(_ x: Double, _ hill: CGFloat) -> CGFloat {
        let w = size.width, u = (x - w * 0.66) / (w * 1.3)
        return size.height - hill + w * 0.31 * (1 - sqrt(max(0, 1 - u * u)))
    }
}

struct Backdrop: View {
    @Environment(\.colorScheme) private var scheme
    let place: Place
    let board: Board
    let hill: CGFloat
    let date: Date
    var disc = true

    var body: some View {
        let sky = SkyNow(date), l = place.look(sky, dark: scheme == .dark)
        let w = board.size.width, h = board.size.height
        GeometryReader { g in
            ZStack {
                LinearGradient(colors: [l.top.color, l.low.color], startPoint: .top, endPoint: .bottom)
                if disc {
                    if sky.sunUp > -9 {
                        Sun(up: sky.sunUp, size: board == .small ? 30 : 36).position(board.spot(up: sky.sunUp, across: sky.sunAcross, hill: hill))
                    }
                    if sky.moonUp > -9, sky.moonShows > 0 {
                        Moon(lit: sky.moonLit, tilt: sky.moonTilt, size: board == .small ? 25 : 31)
                            .opacity(sky.moonShows)
                            .position(board.spot(up: sky.moonUp, across: sky.moonAcross, hill: hill))
                    }
                }
                Ellipse().fill(l.hill.color).frame(width: w * 2.6, height: w * 0.62).position(x: w * 0.66, y: h - hill + w * 0.31)
                Rectangle().fill(l.hill.color).frame(height: max(0, hill - w * 0.2)).frame(maxHeight: .infinity, alignment: .bottom)
            }
            .frame(width: w, height: h)
            .fitted(board, in: g.size)
            // Each minute's sky glides into the next.
            .animation(.easeInOut(duration: 2), value: date)
        }
    }
}

/// Bright yellow with a soft glow; deeper and more orange near the horizon.
struct Sun: View {
    let up: Double
    let size: CGFloat
    var body: some View {
        let low = 1 - ease(0, 22, up)
        let core = RGB(0xFFE24A).mix(RGB(0xFF8A3C), low), rim = RGB(0xFFC21F).mix(RGB(0xF9633B), low)
        ZStack {
            Circle().fill(RadialGradient(colors: [Color(red: 1, green: 0.96, blue: 0.72).opacity(0.75), Color(red: 1, green: 0.96, blue: 0.72).opacity(0)], center: .center, startRadius: size * 0.42, endRadius: size * 1.05)).frame(width: size * 2.1, height: size * 2.1)
            Circle().fill(LinearGradient(colors: [core.color, rim.color], startPoint: .top, endPoint: .bottom)).frame(width: size, height: size)
        }
    }
}

/// Tonight's moon: the part that is really lit, turned the way it really faces.
struct Moon: View {
    let lit: Double
    let tilt: Double
    let size: CGFloat
    var body: some View {
        let sea = Color(red: 0.90, green: 0.82, blue: 0.62).opacity(0.75)
        ZStack {
            Circle().fill(.white.opacity(0.07))
            ZStack {
                Color(red: 1, green: 0.95, blue: 0.80)
                Circle().fill(sea).frame(width: size * 0.26).offset(x: size * 0.14, y: -size * 0.20)
                Circle().fill(sea).frame(width: size * 0.18).offset(x: size * 0.24, y: size * 0.16)
                Circle().fill(sea).frame(width: size * 0.20).offset(x: -size * 0.20, y: size * 0.08)
            }
            .clipShape(Phase(lit: lit))
            .rotationEffect(.radians(tilt))
        }
        .frame(width: size, height: size)
    }
}

/// The lit part of a disc, bright side to the right.
struct Phase: Shape {
    var lit: Double
    func path(in r: CGRect) -> Path {
        let c = CGPoint(x: r.midX, y: r.midY), R = r.width / 2, k = R * 0.5523
        let e = R * (1 - 2 * lit), ek = e * 0.5523 // where the shadow's edge crosses the middle
        var p = Path()
        p.addArc(center: c, radius: R, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: false)
        p.addCurve(to: CGPoint(x: c.x + e, y: c.y), control1: CGPoint(x: c.x + ek, y: c.y + R), control2: CGPoint(x: c.x + e, y: c.y + k))
        p.addCurve(to: CGPoint(x: c.x, y: c.y - R), control1: CGPoint(x: c.x + e, y: c.y - k), control2: CGPoint(x: c.x + ek, y: c.y - R))
        p.closeSubpath()
        return p
    }
}

private extension View {
    /// Drawn at the board's own size, scaled to cover the widget.
    func fitted(_ b: Board, in s: CGSize) -> some View {
        scaleEffect(max(s.width / b.size.width, s.height / b.size.height)).frame(width: s.width, height: s.height)
    }
}

// MARK: - A scene

/// Backdrop, Femata, words on the sky and words on the hill.
struct Scene<Sky: View, Ground: View>: View {
    @Environment(\.colorScheme) private var scheme
    let place: Place
    let board: Board
    let date: Date
    var face: String?
    var faceWidth: CGFloat = 78
    var hill: CGFloat
    var disc = true
    @ViewBuilder let sky: (Color) -> Sky
    @ViewBuilder let ground: (Color) -> Ground

    private var faceSpot: CGPoint {
        switch board {
        case .small: return faceWidth < 70 ? CGPoint(x: 119, y: 96) : CGPoint(x: 113, y: 90)
        case .medium: return CGPoint(x: 272, y: 78)
        case .large: return CGPoint(x: 274, y: 77)
        }
    }

    var body: some View {
        let l = place.look(SkyNow(date), dark: scheme == .dark)
        GeometryReader { g in
            ZStack(alignment: .topLeading) {
                if let face { FemataFace(name: face).frame(width: faceWidth).position(faceSpot) }
                sky(l.ink.color).foregroundStyle(l.ink.color)
                ground(l.hill.color).foregroundStyle(.white)
            }
            .frame(width: board.size.width, height: board.size.height, alignment: .topLeading)
            .fitted(board, in: g.size)
        }
        .containerBackground(for: .widget) { Backdrop(place: place, board: board, hill: hill, date: date, disc: disc) }
    }
}

/// Femata keeps their own colors when the Home Screen is tinted.
struct FemataFace: View {
    let name: String
    var body: some View {
        if #available(iOS 18.0, *) { Image(name).resizable().widgetAccentedRenderingMode(.fullColor).scaledToFit() } else { Image(name).resizable().scaledToFit() }
    }
}

/// One line that shrinks a little, then trims, rather than running into Femata.
func line(_ s: String, _ size: CGFloat, _ weight: Font.Weight = .semibold, max width: CGFloat, dim: Double = 1) -> some View {
    Text(s).font(.system(size: size, weight: weight)).opacity(dim).lineLimit(1).minimumScaleFactor(0.7).frame(width: width, alignment: .leading)
}

struct PlayLabel: View {
    let text: String
    let color: Color
    var body: some View {
        HStack(spacing: 9) {
            Circle().fill(.white).frame(width: 34, height: 34).overlay { Image(systemName: "play.fill").font(.system(size: 14, weight: .semibold)).foregroundStyle(color).offset(x: 1) }
            Text(text).font(.system(size: 15, weight: .semibold)).lineLimit(1)
        }
    }
}

/// Small: a number (or a time) with its label, and one line on the hill.
struct SmallScene: View {
    let place: Place
    let date: Date
    let face: String
    var number: String?
    var label: String
    var time: String?
    let ground: String
    var body: some View {
        Scene(place: place, board: .small, date: date, face: face, faceWidth: time == nil ? 78 : 66, hill: 46) { _ in
            if let number {
                VStack(alignment: .leading, spacing: -2) { line(number, 42, .bold, max: 84); line(label, 13, max: 84, dim: 0.85) }.offset(x: 16, y: 10)
            } else {
                VStack(alignment: .leading, spacing: 0) { line(label, 13, max: 126, dim: 0.85); line(time ?? "", 33, .bold, max: 104) }.offset(x: 16, y: 14)
            }
        } ground: { _ in line(ground, 13, max: 126).offset(x: 16, y: 129) }
    }
}

/// Medium: a title with a line above or below it, and one line on the hill.
struct MediumScene<Ground: View>: View {
    let place: Place
    let date: Date
    let face: String
    var above: String?
    let title: String
    var titleSize: CGFloat = 23
    var below: String?
    @ViewBuilder let ground: (Color) -> Ground
    var body: some View {
        Scene(place: place, board: .medium, date: date, face: face, faceWidth: 102, hill: 50) { _ in
            VStack(alignment: .leading, spacing: titleSize > 30 ? -1 : 1) {
                if let above { line(above, 14, .medium, max: 204, dim: 0.85) }
                line(title, titleSize, .bold, max: 210)
                if let below { line(below, 14, .medium, max: 204, dim: 0.85) }
            }.offset(x: 18, y: 15)
        } ground: { c in ground(c) }
    }
}
extension MediumScene where Ground == AnyView {
    init(place: Place, date: Date, face: String, above: String? = nil, title: String, titleSize: CGFloat = 23, below: String? = nil, hillText: String) {
        self.init(place: place, date: date, face: face, above: above, title: title, titleSize: titleSize, below: below) { _ in AnyView(line(hillText, 15, max: 236).offset(x: 18, y: 126)) }
    }
}

/// The week in bars, standing on the hill.
struct WeekScene: View {
    let date: Date
    let total: Int
    let unit: String
    let values: [Int]
    let today: Int
    /// Days already over are quieter (a teacher's week is mostly still to come).
    var fadePast = false
    var body: some View {
        let most = CGFloat(Swift.max(1, values.max() ?? 1)), names = ["M", "T", "W", "T", "F", "S", "S"]
        Scene(place: .sea, board: .medium, date: date, face: nil, hill: 32, disc: false) { _ in
            VStack(alignment: .leading, spacing: -1) { line("This week", 14, .medium, max: 126, dim: 0.85); line("\(total)", 42, .bold, max: 126); line(unit, 14, .medium, max: 126, dim: 0.85) }.offset(x: 18, y: 15)
        } ground: { _ in
            HStack(alignment: .bottom, spacing: 11) {
                ForEach(0..<7, id: \.self) { i in
                    let v = i < values.count ? values[i] : 0
                    VStack(spacing: 7) {
                        Spacer(minLength: 0)
                        Capsule().fill(.white.opacity(v == 0 ? 0.5 : fadePast && i < today ? 0.7 : 1)).frame(width: 12, height: v == 0 ? 12 : Swift.max(14, CGFloat(v) / most * 86))
                        Text(names[i]).font(.system(size: 12, weight: i == today ? .bold : .medium)).opacity(i == today ? 1 : 0.8).frame(width: 14)
                    }
                }
            }.frame(height: 134).offset(x: 156, y: 14)
        }
    }
}

/// Large: the lessons, one line each, on the hill.
struct ListScene: View {
    struct Row: Hashable { let title, detail, time: String }
    let date: Date
    let above: String
    let title: String
    let face: String
    let rows: [Row]
    let empty: String
    var body: some View {
        Scene(place: .meadow, board: .large, date: date, face: face, faceWidth: 92, hill: 240) { _ in
            VStack(alignment: .leading, spacing: 0) { line(above, 14, .medium, max: 200, dim: 0.85); line(title, 25, .bold, max: 200) }.offset(x: 18, y: 16)
        } ground: { _ in
            if rows.isEmpty {
                line(empty, 16, max: 300).offset(x: 18, y: 156)
            } else {
                VStack(spacing: 0) {
                    ForEach(Array(rows.enumerated()), id: \.offset) { i, r in
                        if i > 0 { Rectangle().fill(.white.opacity(0.18)).frame(height: 0.7) }
                        HStack(spacing: 10) {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(r.title).font(.system(size: 16, weight: .semibold)).lineLimit(1)
                                Text(r.detail).font(.system(size: 13)).opacity(0.78).lineLimit(1)
                            }
                            Spacer(minLength: 0)
                            Text(r.time).font(.system(size: 17, weight: .semibold)).lineLimit(1).fixedSize()
                        }.frame(height: 50)
                    }
                }.padding(.horizontal, 18).frame(width: 338).offset(y: 142)
            }
        }
    }
}
