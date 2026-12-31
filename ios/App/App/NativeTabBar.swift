import UIKit
import WebKit
import Capacitor
import CoreHaptics
import Photos
import MessageUI
import AVFoundation
import Accelerate
import AuthenticationServices
import CryptoKit

/// The app's main screen: Capacitor's web view, plus the native pieces the
/// web app asks for. Registered in SceneDelegate in place of the plain
/// CAPBridgeViewController.
class MutifViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativeTabBarPlugin())
        bridge?.registerPluginInstance(NativeGlassPlugin())
        bridge?.registerPluginInstance(FemataHapticsPlugin())
        bridge?.registerPluginInstance(FemataNotifyPlugin())
        bridge?.registerPluginInstance(FemataWidgetsPlugin())
        bridge?.registerPluginInstance(FemataSharePlugin())
        bridge?.registerPluginInstance(FemataSignInPlugin())
        bridge?.registerPluginInstance(FemataRecorderPlugin())
        bridge?.registerPluginInstance(FemataMetronomePlugin())
        bridge?.registerPluginInstance(FemataTunerPlugin())
        bridge?.registerPluginInstance(FemataPlayerPlugin())
        bridge?.registerPluginInstance(FemataSoundPlugin())
        // Femata blue behind the page until it paints, so the launch screen
        // runs straight into the web one with no white flash. The page
        // paints its own background over it from then on.
        let blue = UIColor(red: 0.239, green: 0.710, blue: 0.961, alpha: 1)
        view.backgroundColor = blue
        webView?.isOpaque = false
        webView?.backgroundColor = blue
        // Femata, centered where the page's own launch screen draws it, behind
        // the page: there from the first frame instead of after the page has
        // loaded. The page covers it once it paints; launchDone removes it.
        if let web = webView {
            web.scrollView.backgroundColor = .clear
            let femata = UIImageView(image: UIImage(named: "LaunchFemata"))
            femata.tag = MutifViewController.launchTag
            femata.translatesAutoresizingMaskIntoConstraints = false
            web.insertSubview(femata, at: 0)
            NSLayoutConstraint.activate([
                femata.centerXAnchor.constraint(equalTo: web.centerXAnchor),
                femata.centerYAnchor.constraint(equalTo: web.centerYAnchor),
            ])
            DispatchQueue.main.asyncAfter(deadline: .now() + 12) { femata.removeFromSuperview() }
        }
    }

    static let launchTag = 4242
}

/// WebKit gives every text box in a page a bar over the keyboard and offers
/// no setting for it. The view that owns the keyboard is given a subclass
/// whose bar is nothing while `hidden`, and WebKit's own otherwise.
enum KeyboardBar {
    static var hidden = false
    private static let name = "FemataWebContentView"

    static func install(in web: UIView) {
        guard let scroll = (web as? WKWebView)?.scrollView,
              let content = scroll.subviews.first(where: { NSStringFromClass(type(of: $0)).hasPrefix("WKContentView") }),
              let base: AnyClass = object_getClass(content), NSStringFromClass(base) != name else { return }
        let getter = #selector(getter: UIResponder.inputAccessoryView)
        guard let method = class_getInstanceMethod(base, getter) else { return }
        if NSClassFromString(name) == nil, let made = objc_allocateClassPair(base, name, 0) {
            typealias Getter = @convention(c) (AnyObject, Selector) -> UIView?
            let original = unsafeBitCast(method_getImplementation(method), to: Getter.self)
            let bar: @convention(block) (AnyObject) -> UIView? = { hidden ? nil : original($0, getter) }
            class_addMethod(made, getter, imp_implementationWithBlock(bar), method_getTypeEncoding(method))
            objc_registerClassPair(made)
        }
        if let ours = NSClassFromString(name) { object_setClass(content, ours) }
    }
}

/// Apple's own tab bar (UITabBar), floating over the web view.
///
/// Apple's guidance for Liquid Glass ("Adopting Liquid Glass") is to use the
/// standard system components: a UIKit tab bar picks up the material and its
/// behavior by itself — the glass that lenses what scrolls beneath, the
/// selection that morphs and magnifies as a finger drags across the items —
/// none of which a web page can reproduce. So inside the iPhone app the web
/// tab bar steps aside and this one is shown instead. The web app decides
/// what is in it (`configure`), which item is selected (`select`) and when
/// it shows (`setVisible`); a tap comes back as a `select` event.
@objc(NativeTabBarPlugin)
public class NativeTabBarPlugin: CAPPlugin, CAPBridgedPlugin, UITabBarDelegate {
    public let identifier = "NativeTabBarPlugin"
    public let jsName = "NativeTabBar"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "select", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setVisible", returnType: CAPPluginReturnPromise),
    ]

    private var tabBar: UITabBar?
    private var ids: [String] = []

    override public func load() {
        // `-tabbarDemo` at launch shows a sample bar before signing in — for
        // checking the native look in the simulator only.
        if ProcessInfo.processInfo.arguments.contains("-tabbarDemo") {
            DispatchQueue.main.async {
                self.apply(items: [
                    ["id": "today", "title": "Today", "symbol": "sun.max"],
                    ["id": "calendar", "title": "Calendar", "symbol": "calendar"],
                    ["id": "students", "title": "Students", "symbol": "person.2"],
                    ["id": "review", "title": "Review", "symbol": "checklist", "badge": "2"],
                    ["id": "more", "title": "More", "symbol": "ellipsis"],
                ], selected: "today")
                self.tabBar?.isHidden = false
            }
        }
    }

    private func ensureBar() -> UITabBar? {
        if let bar = tabBar { return bar }
        guard let host = bridge?.viewController?.view else { return nil }
        let bar = UITabBar()
        // Hidden until the web app says its page is on screen (setVisible).
        bar.isHidden = true
        bar.translatesAutoresizingMaskIntoConstraints = false
        bar.delegate = self
        host.addSubview(bar)
        NSLayoutConstraint.activate([
            bar.leadingAnchor.constraint(equalTo: host.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: host.trailingAnchor),
            bar.bottomAnchor.constraint(equalTo: host.bottomAnchor),
        ])
        tabBar = bar
        return bar
    }

    private func apply(items: [[String: Any]], selected: String?, tint: String? = nil) {
        guard let bar = ensureBar() else { return }
        // The app's own blue for the selected item, used sparingly as Apple
        // asks; everything else stays the system's.
        if let tint = tint, let color = UIColor(hex: tint) { bar.tintColor = color }
        ids = items.compactMap { $0["id"] as? String }
        let built: [UITabBarItem] = items.enumerated().map { index, item in
            let title = item["title"] as? String ?? ""
            let symbol = item["symbol"] as? String ?? "circle"
            // Light strokes at rest, regular when selected: the default weight
            // read heavy beside the app's own thin icons.
            let rest = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(weight: .light))
            let lit = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(weight: .regular))
            let tabItem = UITabBarItem(title: title, image: rest, selectedImage: lit)
            tabItem.tag = index
            if let badge = item["badge"] as? String, !badge.isEmpty { tabItem.badgeValue = badge }
            tabItem.accessibilityLabel = title
            return tabItem
        }
        bar.setItems(built, animated: false)
        if let selected = selected, let i = ids.firstIndex(of: selected) {
            bar.selectedItem = built[i]
        }
        // Showing it is setVisible's call alone: refreshing the tabs (a new
        // badge count) used to bring the bar back on pages that hide it.
    }

    @objc func configure(_ call: CAPPluginCall) {
        let items = call.getArray("items", [String: Any].self) ?? []
        let selected = call.getString("selected")
        let tint = call.getString("tint")
        DispatchQueue.main.async {
            self.apply(items: items, selected: selected, tint: tint)
            call.resolve()
        }
    }

    @objc func select(_ call: CAPPluginCall) {
        let id = call.getString("id")
        DispatchQueue.main.async {
            if let bar = self.tabBar {
                if let id = id, let i = self.ids.firstIndex(of: id), let items = bar.items, i < items.count {
                    bar.selectedItem = items[i]
                } else {
                    // A page that is not one of the tabs: nothing lit.
                    bar.selectedItem = nil
                }
            }
            call.resolve()
        }
    }

    @objc func setVisible(_ call: CAPPluginCall) {
        let visible = call.getBool("visible") ?? true
        DispatchQueue.main.async {
            self.tabBar?.isHidden = !visible
            call.resolve()
        }
    }

    public func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
        guard item.tag >= 0, item.tag < ids.count else { return }
        notifyListeners("select", data: ["id": ids[item.tag]])
    }
}

/// Apple's own Liquid Glass controls, placed over the page where the web app
/// asks: a glass button (`button`) or a glass bar holding a segmented control
/// (`segmented`). Like the tab bar, they get the real material — the lensing,
/// the press that swells and magnifies, the selection that slides under a
/// dragging finger — which a web page cannot draw. The web app keeps its own
/// control in place (invisible) and tells us where it is; taps come back as
/// a `tap` event, segment changes as `change`.
@objc(NativeGlassPlugin)
public class NativeGlassPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeGlassPlugin"
    public let jsName = "NativeGlass"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "button", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "segmented", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "launchDone", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appearance", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "keyboardBar", returnType: CAPPluginReturnPromise),
    ]

    /// The app's own Light/Dark choice, so Apple's controls (tab bar, glass,
    /// keyboard) match the page rather than the phone's setting.
    @objc func appearance(_ call: CAPPluginCall) {
        let style = call.getString("style") ?? "system"
        DispatchQueue.main.async {
            let s: UIUserInterfaceStyle = style == "dark" ? .dark : style == "light" ? .light : .unspecified
            self.bridge?.viewController?.view.window?.overrideUserInterfaceStyle = s
            self.bridge?.viewController?.overrideUserInterfaceStyle = s
            call.resolve()
        }
    }

    /// The bar of arrows and a tick over the keyboard, on or off (a chat has none).
    @objc func keyboardBar(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? true
        DispatchQueue.main.async {
            KeyboardBar.hidden = !on
            if let web = self.bridge?.webView { KeyboardBar.install(in: web) }
            call.resolve()
        }
    }

    /// The page's launch screen has finished: the native Femata behind it can go.
    @objc func launchDone(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.bridge?.webView?.viewWithTag(MutifViewController.launchTag)?.removeFromSuperview()
            // From here what shows behind the page (under the keyboard, past
            // the edges) is the page's own ground, not the launch blue.
            self.bridge?.webView?.backgroundColor = .systemBackground
            self.bridge?.viewController?.view.backgroundColor = .systemBackground
            call.resolve()
        }
    }

    private var views: [String: UIView] = [:]

    override public func load() {
        // `-glassDemo` at launch shows a sample of each — for checking the
        // native look in the simulator only.
        guard ProcessInfo.processInfo.arguments.contains("-glassDemo") else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) {
            let seg = CAPPluginCall(callbackId: "demo", methodName: "segmented", options: ["id": "demo-seg", "items": ["To review 3", "Sent back 1", "Approved 8", "All 12"], "selected": 0, "tint": "#1F8FD1", "x": 12, "y": 640, "width": 378, "height": 52], success: { _, _ in }, error: { _ in })
            let btn = CAPPluginCall(callbackId: "demo", methodName: "button", options: ["id": "demo-btn", "symbol": "plus", "prominent": true, "tint": "#1F8FD1", "x": 318, "y": 560, "width": 56, "height": 56], success: { _, _ in }, error: { _ in })
            if let seg = seg { self.segmented(seg) }
            if let btn = btn { self.button(btn) }
        }
    }

    /// Per control, the box it is cut off at: the page's scroll area, so a
    /// control that scrolls with the page slides under its edges.
    private var clips: [String: UIView] = [:]

    /// The web view's CSS pixels are its points, measured from its own corner.
    private func place(_ v: UIView, _ call: CAPPluginCall) {
        guard let host = bridge?.viewController?.view, let web = bridge?.webView else { return }
        func num(_ k: String, _ d: Double) -> Double { (call.options[k] as? NSNumber)?.doubleValue ?? d }
        let r = web.convert(CGRect(x: num("x", 0), y: num("y", 0), width: num("width", 44), height: num("height", 44)), to: host)
        let id = call.getString("id") ?? ""
        if let c = call.getObject("clip") {
            func cn(_ k: String) -> Double { (c[k] as? NSNumber)?.doubleValue ?? 0 }
            let box = clips[id] ?? {
                let made = PassThroughView()
                made.clipsToBounds = true
                made.backgroundColor = .clear
                clips[id] = made
                return made
            }()
            box.frame = web.convert(CGRect(x: cn("x"), y: cn("y"), width: cn("width"), height: cn("height")), to: host)
            if box.superview == nil { host.addSubview(box) }
            if v.superview !== box { v.removeFromSuperview(); box.addSubview(v) }
            v.frame = r.offsetBy(dx: -box.frame.minX, dy: -box.frame.minY)
        } else {
            if v.superview !== host { v.removeFromSuperview(); host.addSubview(v) }
            v.frame = r
        }
        v.isHidden = false
    }

    @objc func button(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? "button"
        let symbol = call.getString("symbol")
        let title = call.getString("title")
        let prominent = call.getBool("prominent") ?? false
        let tint = call.getString("tint").flatMap { UIColor(hex: $0) }
        let label = call.getString("label")
        DispatchQueue.main.async { [weak self] in
            guard let self else { call.resolve(); return }
            let b = (self.views[id] as? UIButton) ?? {
                let made = UIButton(type: .system)
                made.addAction(UIAction { [weak self] _ in self?.notifyListeners("tap", data: ["id": id]) }, for: .primaryActionTriggered)
                self.views[id] = made
                return made
            }()
            var cfg: UIButton.Configuration
            if #available(iOS 26.0, *) { cfg = prominent ? .prominentGlass() : .glass() }
            else { cfg = prominent ? .filled() : .tinted() }
            cfg.cornerStyle = .capsule
            // With words, the page's own button size (14pt), so it fits the
            // space the web button leaves; an icon alone is drawn larger.
            if let s = symbol {
                cfg.image = UIImage(systemName: s, withConfiguration: UIImage.SymbolConfiguration(pointSize: title == nil ? 20 : 13, weight: .semibold))
            }
            if let t = title {
                var a = AttributedString(t)
                a.font = UIFont.systemFont(ofSize: 14, weight: .semibold)
                cfg.attributedTitle = a
                cfg.titleLineBreakMode = .byClipping
            }
            cfg.imagePadding = 6
            cfg.contentInsets = NSDirectionalEdgeInsets(top: 0, leading: 12, bottom: 0, trailing: 12)
            b.configuration = cfg
            if let t = tint { b.tintColor = t }
            b.accessibilityLabel = label ?? title
            self.place(b, call)
            call.resolve()
        }
    }

    @objc func segmented(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? "segmented"
        let items = call.getArray("items", String.self) ?? []
        let selected = call.getInt("selected") ?? 0
        DispatchQueue.main.async { [weak self] in
            guard let self else { call.resolve(); return }
            // Apple's segmented control on its own: no glass bar around it,
            // just its gray track and white thumb.
            let bar: UIVisualEffectView
            let seg: UISegmentedControl
            if let existing = self.views[id] as? UIVisualEffectView, let s = existing.contentView.subviews.first as? UISegmentedControl {
                bar = existing; seg = s
            } else {
                bar = UIVisualEffectView(effect: nil)
                bar.layer.cornerRadius = 26
                bar.layer.cornerCurve = .continuous
                bar.clipsToBounds = true
                seg = UISegmentedControl()
                seg.translatesAutoresizingMaskIntoConstraints = false
                bar.contentView.addSubview(seg)
                NSLayoutConstraint.activate([
                    seg.leadingAnchor.constraint(equalTo: bar.contentView.leadingAnchor),
                    seg.trailingAnchor.constraint(equalTo: bar.contentView.trailingAnchor),
                    seg.centerYAnchor.constraint(equalTo: bar.contentView.centerYAnchor),
                    seg.heightAnchor.constraint(equalToConstant: 40),
                ])
                seg.addAction(UIAction { [weak self, weak seg] _ in
                    guard let seg = seg else { return }
                    self?.notifyListeners("change", data: ["id": id, "index": seg.selectedSegmentIndex])
                }, for: .valueChanged)
                self.views[id] = bar
            }
            let current = (0..<seg.numberOfSegments).map { seg.titleForSegment(at: $0) ?? "" }
            if current != items {
                seg.removeAllSegments()
                for (i, t) in items.enumerated() { seg.insertSegment(withTitle: t, at: i, animated: false) }
            }
            if seg.selectedSegmentIndex != selected { seg.selectedSegmentIndex = selected }
            let font = UIFont.systemFont(ofSize: 13, weight: .semibold)
            // The chosen piece in full ink, the others quieter, so the choice
            // reads at a glance (as on the website).
            seg.setTitleTextAttributes([.font: font, .foregroundColor: UIColor.secondaryLabel], for: .normal)
            seg.setTitleTextAttributes([.font: font, .foregroundColor: UIColor.label], for: .selected)
            self.place(bar, call)
            let f = bar.frame
            bar.frame = CGRect(x: f.minX, y: f.midY - 26, width: f.width, height: 52)
            call.resolve()
        }
    }

    @objc func remove(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        DispatchQueue.main.async {
            self.views[id]?.removeFromSuperview()
            self.views[id] = nil
            self.clips[id]?.removeFromSuperview()
            self.clips[id] = nil
            call.resolve()
        }
    }
}

/// A box that only clips what is inside it: touches anywhere but on its
/// control go straight through to the page (and the tab bar) beneath.
private final class PassThroughView: UIView {
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        let hit = super.hitTest(point, with: event)
        return hit === self ? nil : hit
    }
}

private extension UIColor {
    /// "#RRGGBB"
    convenience init?(hex: String) {
        var h = hex.trimmingCharacters(in: .whitespaces)
        if h.hasPrefix("#") { h.removeFirst() }
        guard h.count == 6, let v = UInt32(h, radix: 16) else { return nil }
        self.init(red: CGFloat((v >> 16) & 0xFF) / 255, green: CGFloat((v >> 8) & 0xFF) / 255, blue: CGFloat(v & 0xFF) / 255, alpha: 1)
    }
}


/// The app's haptics: each moment its own pattern of taps and rumbles,
/// played with Core Haptics so strength, sharpness and length can all be
/// shaped (a soft purr for a pat, a thud for a drop, a rising rumble into
/// a pop for a commitment). The web app sends the pattern; nothing here
/// knows what the moments are.
///
/// `play({ events: [{ t, i, s, d? }] })`: t = start in seconds, i =
/// intensity 0–1, s = sharpness 0–1, d = length in seconds for a rumble
/// (none: a single tap).
@objc(FemataHapticsPlugin)
public class FemataHapticsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FemataHapticsPlugin"
    public let jsName = "FemataHaptics"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
    ]

    private var engine: CHHapticEngine?
    private lazy var fallback = UIImpactFeedbackGenerator(style: .medium)

    private func readyEngine() -> CHHapticEngine? {
        guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return nil }
        if let e = engine { return e }
        do {
            let e = try CHHapticEngine()
            e.isAutoShutdownEnabled = true
            // The system stops the engine when the app goes to the
            // background; it starts again on the next pattern.
            e.resetHandler = { [weak e] in try? e?.start() }
            try e.start()
            engine = e
            return e
        } catch {
            return nil
        }
    }

    @objc func play(_ call: CAPPluginCall) {
        let raw = call.getArray("events") as? [[String: Any]] ?? []
        DispatchQueue.main.async {
            let events: [CHHapticEvent] = raw.compactMap { ev in
                let t = (ev["t"] as? NSNumber)?.doubleValue ?? 0
                let i = Float((ev["i"] as? NSNumber)?.doubleValue ?? 0.5)
                let s = Float((ev["s"] as? NSNumber)?.doubleValue ?? 0.5)
                let params = [
                    CHHapticEventParameter(parameterID: .hapticIntensity, value: max(0, min(1, i))),
                    CHHapticEventParameter(parameterID: .hapticSharpness, value: max(0, min(1, s))),
                ]
                if let d = (ev["d"] as? NSNumber)?.doubleValue, d > 0 {
                    return CHHapticEvent(eventType: .hapticContinuous, parameters: params, relativeTime: t, duration: d)
                }
                return CHHapticEvent(eventType: .hapticTransient, parameters: params, relativeTime: t)
            }
            guard !events.isEmpty else { return }
            guard let engine = self.readyEngine() else {
                // No Core Haptics: one plain tap, so a moment still lands.
                self.fallback.impactOccurred(intensity: CGFloat((raw.first?["i"] as? NSNumber)?.doubleValue ?? 0.6))
                return
            }
            do {
                try engine.start()
                let player = try engine.makePlayer(with: CHHapticPattern(events: events, parameters: []))
                try player.start(atTime: CHHapticTimeImmediate)
            } catch {
                self.fallback.impactOccurred()
            }
        }
        call.resolve()
    }
}


/// Share cards, out of the app: saved straight to Photos, or attached to a
/// new message, without the system share sheet in between. The card is
/// drawn by the web app and arrives as base64 PNG.
@objc(FemataSharePlugin)
public class FemataSharePlugin: CAPPlugin, CAPBridgedPlugin, MFMessageComposeViewControllerDelegate {
    public let identifier = "FemataSharePlugin"
    public let jsName = "FemataShare"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveImage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "canMessage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "message", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareLink", returnType: CAPPluginReturnPromise),
    ]

    private var pending: CAPPluginCall?

    private func image(_ call: CAPPluginCall) -> (Data, UIImage)? {
        guard let b64 = call.getString("data"),
              let data = Data(base64Encoded: b64),
              let img = UIImage(data: data) else { return nil }
        return (data, img)
    }

    /// Into the photo library (add-only permission, asked the first time).
    @objc func saveImage(_ call: CAPPluginCall) {
        guard let (_, img) = image(call) else { call.reject("No image"); return }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                call.resolve(["saved": false, "denied": true]); return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAsset(from: img)
            }) { ok, _ in call.resolve(["saved": ok]) }
        }
    }

    @objc func canMessage(_ call: CAPPluginCall) {
        call.resolve(["ok": MFMessageComposeViewController.canSendText() && MFMessageComposeViewController.canSendAttachments()])
    }

    /// A new message with the card attached and the words written; the
    /// person picks who it goes to and taps send themselves.
    @objc func message(_ call: CAPPluginCall) {
        let attachment = image(call)?.0
        DispatchQueue.main.async {
            guard MFMessageComposeViewController.canSendText() else { call.resolve(["sent": false]); return }
            let vc = MFMessageComposeViewController()
            vc.messageComposeDelegate = self
            vc.body = call.getString("text") ?? ""
            if let data = attachment { vc.addAttachmentData(data, typeIdentifier: "public.png", filename: "femata.png") }
            self.pending = call
            self.bridge?.viewController?.present(vc, animated: true)
        }
    }

    /// The system share sheet with a link (which every app unfurls into
    /// the card), opened natively so it works even after the link was
    /// made — a web share has to come straight from the tap.
    @objc func shareLink(_ call: CAPPluginCall) {
        guard let s = call.getString("url"), let url = URL(string: s) else { call.reject("No link"); return }
        let text = call.getString("text") ?? ""
        DispatchQueue.main.async {
            let vc = UIActivityViewController(activityItems: [text, url], applicationActivities: nil)
            vc.completionWithItemsHandler = { _, done, _, _ in call.resolve(["shared": done]) }
            if let pop = vc.popoverPresentationController, let v = self.bridge?.viewController?.view {
                pop.sourceView = v
                pop.sourceRect = CGRect(x: v.bounds.midX, y: v.bounds.maxY - 80, width: 1, height: 1)
            }
            self.bridge?.viewController?.present(vc, animated: true)
        }
    }

    public func messageComposeViewController(_ controller: MFMessageComposeViewController, didFinishWith result: MessageComposeResult) {
        controller.dismiss(animated: true)
        pending?.resolve(["sent": result == .sent])
        pending = nil
    }
}

/// Google and Apple sign-in in the app, where Firebase's web pop-ups cannot
/// open. Each hands back an ID token; the web side signs in to Firebase with
/// it (src/lib/firebase/auth.ts). Apple needs the Sign in with Apple
/// capability (paid Apple Developer Program); Google, the iOS client ID.
public class FemataSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "FemataSignInPlugin"
    public let jsName = "FemataSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "apple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "google", returnType: CAPPluginReturnPromise),
    ]
    private var pending: CAPPluginCall?
    private var session: ASWebAuthenticationSession?

    private var window: UIWindow {
        bridge?.viewController?.view.window ?? UIWindow()
    }
    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { window }
    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window }

    // MARK: Apple

    @objc func apple(_ call: CAPPluginCall) {
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.fullName, .email]
        request.nonce = call.getString("nonce")
        pending = call
        DispatchQueue.main.async {
            let c = ASAuthorizationController(authorizationRequests: [request])
            c.delegate = self
            c.presentationContextProvider = self
            c.performRequests()
        }
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = cred.identityToken, let token = String(data: data, encoding: .utf8) else {
            pending?.reject("No token"); pending = nil; return
        }
        var out: [String: Any] = ["idToken": token]
        // The one-time code too: with it Firebase can revoke this Apple
        // sign-in when the account is deleted (App Store 5.1.1(v)).
        if let c = cred.authorizationCode, let code = String(data: c, encoding: .utf8) { out["code"] = code }
        pending?.resolve(out)
        pending = nil
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let cancelled = (error as? ASAuthorizationError)?.code == .canceled
        pending?.reject(cancelled ? "cancelled" : error.localizedDescription)
        pending = nil
    }

    // MARK: Google (OAuth with PKCE in the system's sign-in sheet)

    @objc func google(_ call: CAPPluginCall) {
        guard let clientId = call.getString("clientId"), clientId.hasSuffix(".apps.googleusercontent.com") else {
            call.reject("Google sign-in is not set up"); return
        }
        let scheme = clientId.split(separator: ".").reversed().joined(separator: ".")
        let redirect = "\(scheme):/oauth2redirect"
        let verifier = Self.random()
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64URL
        let state = Self.random()
        var url = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        url.queryItems = [
            .init(name: "client_id", value: clientId), .init(name: "redirect_uri", value: redirect),
            .init(name: "response_type", value: "code"), .init(name: "scope", value: "openid email profile"),
            .init(name: "code_challenge", value: challenge), .init(name: "code_challenge_method", value: "S256"),
            .init(name: "state", value: state), .init(name: "prompt", value: "select_account"),
        ]
        DispatchQueue.main.async {
            let s = ASWebAuthenticationSession(url: url.url!, callbackURLScheme: scheme) { back, error in
                self.session = nil
                if let error = error {
                    let cancelled = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                    call.reject(cancelled ? "cancelled" : error.localizedDescription); return
                }
                let items = URLComponents(url: back!, resolvingAgainstBaseURL: false)?.queryItems ?? []
                guard items.first(where: { $0.name == "state" })?.value == state,
                      let code = items.first(where: { $0.name == "code" })?.value else {
                    call.reject("Sign-in did not finish"); return
                }
                Self.exchange(code: code, clientId: clientId, redirect: redirect, verifier: verifier, call: call)
            }
            s.presentationContextProvider = self
            self.session = s
            s.start()
        }
    }

    private static func exchange(code: String, clientId: String, redirect: String, verifier: String, call: CAPPluginCall) {
        var req = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var body = URLComponents()
        body.queryItems = [
            .init(name: "code", value: code), .init(name: "client_id", value: clientId),
            .init(name: "redirect_uri", value: redirect), .init(name: "code_verifier", value: verifier),
            .init(name: "grant_type", value: "authorization_code"),
        ]
        req.httpBody = body.percentEncodedQuery?.data(using: .utf8)
        URLSession.shared.dataTask(with: req) { data, _, _ in
            guard let data = data,
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let token = json["id_token"] as? String else {
                call.reject("Google did not return a sign-in"); return
            }
            call.resolve(["idToken": token])
        }.resume()
    }

    private static func random() -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        return Data(bytes).base64URL
    }
}

private extension Data {
    var base64URL: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

/// Recording a take natively. The web view's recorder stops when the phone
/// locks; this one keeps recording (the "audio" background mode in
/// Info.plist) and asks for the microphone as Femata, not "localhost".
/// The file is AAC in an .m4a, handed back by path (src/lib/audio/nativeRecorder.ts).
public class FemataRecorderPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FemataRecorderPlugin"
    public let jsName = "FemataRecorder"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]
    private var recorder: AVAudioRecorder?

    /// While a take is running: after a call, Siri or the web view changing
    /// the audio session (it may, when the app comes back to the front), the
    /// session is set up again and the recorder carries on from where it was.
    public override func load() {
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        nc.addObserver(self, selector: #selector(backInFront), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    private func configure() throws { try FemataAudio.configure() }

    private func keepRecording() {
        guard let r = recorder else { return }
        let session = AVAudioSession.sharedInstance()
        if session.category != .playAndRecord || !r.isRecording {
            try? configure()
            if !r.isRecording { r.record() }
        }
    }

    @objc private func interrupted(_ n: Notification) {
        guard let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              AVAudioSession.InterruptionType(rawValue: raw) == .ended else { return }
        DispatchQueue.main.async { self.keepRecording() }
    }

    @objc private func backInFront() {
        DispatchQueue.main.async { self.keepRecording() }
    }

    @objc func start(_ call: CAPPluginCall) {
        AVAudioApplication.requestRecordPermission { granted in
            DispatchQueue.main.async {
                guard granted else { call.resolve(["ok": false, "denied": true]); return }
                do {
                    try self.configure()
                    let url = FileManager.default.temporaryDirectory.appendingPathComponent("take-\(Int(Date().timeIntervalSince1970 * 1000)).m4a")
                    let settings: [String: Any] = [
                        AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
                        AVSampleRateKey: 44_100,
                        AVNumberOfChannelsKey: 1,
                        AVEncoderBitRateKey: 96_000,
                        AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue,
                    ]
                    self.recorder?.stop()
                    let r = try AVAudioRecorder(url: url, settings: settings)
                    guard r.record() else { call.resolve(["ok": false]); return }
                    self.recorder = r
                    call.resolve(["ok": true])
                } catch {
                    call.resolve(["ok": false])
                }
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let r = self.recorder else { call.reject("Not recording"); return }
            let seconds = r.currentTime
            r.stop()
            self.recorder = nil
            call.resolve(["path": r.url.absoluteString, "seconds": seconds])
        }
    }
}


/// The one audio setup the app's native sound shares: the recorder and the
/// metronome. Play and record, out of the speaker, mixed with other apps
/// (so it never takes over Now Playing), the same for both, so starting one
/// never reconfigures the other mid-take.
enum FemataAudio {
    static func configure() throws {
        let session = AVAudioSession.sharedInstance()
        if session.category != .playAndRecord || !session.categoryOptions.contains(.mixWithOthers) {
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers])
        }
        try session.setActive(true)
    }
}

/// The metronome, natively (src/lib/audio/metronome.ts drives it in the
/// app). In the web view it was a second, separate audio session: iOS
/// treated it as another app, so starting it interrupted a recording, and
/// it left a "localhost" card in Now Playing. Here it shares the recorder's
/// session, keeps time on the audio clock (clicks are scheduled ahead at an
/// exact sample) and keeps ticking with the phone locked.
public class FemataMetronomePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FemataMetronomePlugin"
    public let jsName = "FemataMetronome"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setBpm", returnType: CAPPluginReturnPromise),
    ]
    private let engine = AVAudioEngine()
    private let player = AVAudioPlayerNode()
    private var click: AVAudioPCMBuffer?
    private var timer: Timer?
    private var bpm: Double = 92
    private var beatsPerBar = 4
    private var beat = 0
    private var next: AVAudioFramePosition = 0
    private var running = false

    public override func load() {
        engine.attach(player)
        let nc = NotificationCenter.default
        // A route change or another session reconfigures the engine and stops it.
        nc.addObserver(self, selector: #selector(restart), name: .AVAudioEngineConfigurationChange, object: engine)
        nc.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
    }

    @objc func start(_ call: CAPPluginCall) {
        bpm = min(240, max(30, call.getDouble("bpm") ?? bpm))
        beatsPerBar = max(1, call.getInt("beatsPerBar") ?? beatsPerBar)
        DispatchQueue.main.async {
            do {
                try self.begin()
                call.resolve(["ok": true])
            } catch {
                self.running = false
                call.resolve(["ok": false])
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.end(); call.resolve() }
    }

    @objc func setBpm(_ call: CAPPluginCall) {
        bpm = min(240, max(30, call.getDouble("bpm") ?? bpm))
        call.resolve()
    }

    private func begin() throws {
        try FemataAudio.configure()
        let format = engine.outputNode.outputFormat(forBus: 0)
        let rate = format.sampleRate > 0 ? format.sampleRate : 48_000
        let mono = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1)!
        if click?.format.sampleRate != rate { click = Self.makeClick(mono) }
        engine.disconnectNodeOutput(player)
        engine.connect(player, to: engine.mainMixerNode, format: mono)
        if !engine.isRunning { try engine.start() }
        player.stop()
        player.play()
        running = true
        beat = 0
        next = now() + AVAudioFramePosition(0.06 * rate)
        timer?.invalidate()
        let t = Timer(timeInterval: 0.025, repeats: true) { [weak self] _ in self?.schedule() }
        RunLoop.main.add(t, forMode: .common)
        timer = t
        schedule()
    }

    private func end() {
        running = false
        timer?.invalidate()
        timer = nil
        player.stop()
        engine.stop()
    }

    /// The player's clock, in samples.
    private func now() -> AVAudioFramePosition {
        guard let node = player.lastRenderTime, let t = player.playerTime(forNodeTime: node) else { return 0 }
        return t.sampleTime
    }

    /// Queues every click landing in the next 100 ms at its exact sample,
    /// and tells the page when each one sounds (for the beat dots).
    private func schedule() {
        guard running, let click = click, engine.isRunning else { return }
        let rate = click.format.sampleRate
        let current = now()
        while next < current + AVAudioFramePosition(0.1 * rate) {
            player.scheduleBuffer(click, at: AVAudioTime(sampleTime: next, atRate: rate), options: [], completionHandler: nil)
            let index = beat % beatsPerBar
            let delay = max(0, Double(next - current) / rate)
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                guard let self = self, self.running else { return }
                self.notifyListeners("beat", data: ["beat": index])
            }
            next += AVAudioFramePosition(60.0 / bpm * rate)
            beat += 1
        }
    }

    @objc private func restart() {
        DispatchQueue.main.async {
            guard self.running else { return }
            let kept = self.beat
            try? self.begin()
            self.beat = kept
        }
    }

    @objc private func interrupted(_ n: Notification) {
        guard let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              AVAudioSession.InterruptionType(rawValue: raw) == .ended else { return }
        restart()
    }

    /// The same click the web metronome made: a 1050 Hz square blip, 55 ms, fast decay.
    private static func makeClick(_ format: AVAudioFormat) -> AVAudioPCMBuffer {
        let rate = format.sampleRate
        let frames = AVAudioFrameCount(0.07 * rate)
        let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames)!
        buf.frameLength = frames
        let out = buf.floatChannelData![0]
        let peak: Float = 0.19
        for i in 0..<Int(frames) {
            let t = Double(i) / rate
            let square: Float = sin(2 * .pi * 1050 * t) >= 0 ? 1 : -1
            // 1 ms up to the peak, then exponentially down to silence by 55 ms.
            let env: Float = t < 0.001 ? Float(t / 0.001) * peak : (t < 0.055 ? peak * Float(pow(0.0001 / Double(peak), (t - 0.001) / 0.054)) : 0)
            out[i] = square * env
        }
        return buf
    }
}


/// The tuner, natively: the microphone through the app's own audio session
/// (src/lib/audio/nativeTuner.ts). Detection is the same normalized
/// autocorrelation as src/lib/audio/pitch.ts, over the same 4096-sample
/// window; only the frequency (or 0 for none) goes to the page.
public class FemataTunerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FemataTunerPlugin"
    public let jsName = "FemataTuner"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]
    private var engine: AVAudioEngine?
    private var window = [Float](repeating: 0, count: 4096)
    private let work = DispatchQueue(label: "femata.tuner")

    @objc func start(_ call: CAPPluginCall) {
        AVAudioApplication.requestRecordPermission { granted in
            DispatchQueue.main.async {
                guard granted else { call.resolve(["ok": false, "denied": true]); return }
                do {
                    self.halt()
                    try FemataAudio.configure()
                    let e = AVAudioEngine()
                    let input = e.inputNode
                    let format = input.outputFormat(forBus: 0)
                    guard format.sampleRate > 0, format.channelCount > 0 else { call.resolve(["ok": false]); return }
                    let rate = format.sampleRate
                    input.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buf, _ in
                        guard let self = self, let ch = buf.floatChannelData?[0] else { return }
                        let n = Int(buf.frameLength)
                        let fresh = Array(UnsafeBufferPointer(start: ch, count: n))
                        self.work.async {
                            let keep = max(0, self.window.count - fresh.count)
                            self.window = Array(self.window.suffix(keep)) + fresh.suffix(self.window.count)
                            let f = Pitch.detect(self.window, rate) ?? 0
                            DispatchQueue.main.async { self.notifyListeners("pitch", data: ["f": f]) }
                        }
                    }
                    try e.start()
                    self.engine = e
                    call.resolve(["ok": true])
                } catch {
                    self.halt()
                    call.resolve(["ok": false])
                }
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.halt(); call.resolve() }
    }

    private func halt() {
        guard let e = engine else { return }
        e.inputNode.removeTap(onBus: 0)
        e.stop()
        engine = nil
        work.async { self.window = [Float](repeating: 0, count: 4096) }
    }
}

/// src/lib/audio/pitch.ts detectPitch, line for line (vDSP for the sums).
enum Pitch {
    static func detect(_ buf: [Float], _ rate: Double) -> Double? {
        let size = buf.count
        var sq: Float = 0
        vDSP_svesq(buf, 1, &sq, vDSP_Length(size))
        if sqrt(sq / Float(size)) < 0.006 { return nil }
        var peak: Float = 0
        vDSP_maxmgv(buf, 1, &peak, vDSP_Length(size))
        let threshold = 0.2 * peak
        var start = 0, end = size - 1
        while start < size / 2 && abs(buf[start]) < threshold { start += 1 }
        while end > size / 2 && abs(buf[end]) < threshold { end -= 1 }
        let trimmed = Array(buf[start..<end])
        let n = trimmed.count
        if n < 512 { return nil }
        let maxLag = min(n, Int(ceil(rate / 40)) + 2)
        var c = [Float](repeating: 0, count: maxLag)
        trimmed.withUnsafeBufferPointer { p in
            for lag in 0..<maxLag {
                var s: Float = 0
                vDSP_dotpr(p.baseAddress!, 1, p.baseAddress! + lag, 1, &s, vDSP_Length(n - lag))
                c[lag] = s
            }
        }
        var d = 0
        while d < maxLag - 1 && c[d] > c[d + 1] { d += 1 }
        var maxVal: Float = -1, maxPos = -1
        for i in d..<maxLag where c[i] > maxVal { maxVal = c[i]; maxPos = i }
        if maxPos <= 0 { return nil }
        var t0 = Double(maxPos)
        if maxPos + 1 < maxLag {
            let y1 = Double(c[maxPos - 1]), y2 = Double(c[maxPos]), y3 = Double(c[maxPos + 1])
            let a = (y1 + y3 - 2 * y2) / 2, b = (y3 - y1) / 2
            if a != 0 { t0 -= b / (2 * a) }
        }
        let f = rate / t0
        if f < 55 || f > 2100 { return nil }
        if c[0] <= 0 || maxVal / c[0] < 0.35 { return nil }
        return f
    }
}

/// Plays takes, natively (src/lib/audio/nativePlayer.ts), louder the way
/// src/lib/audio/loudness.ts makes them on the web: the whole take is
/// measured once (BS.1770 gating, no K-weighting), one gain brings it to
/// -16 LUFS (0 to +24 dB), and a soft limiter keeps peaks from clipping.
/// The louder copy is written once to a temporary file and played from there.
public class FemataPlayerPlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate {
    public let identifier = "FemataPlayerPlugin"
    public let jsName = "FemataPlayer"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "load", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seek", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unload", returnType: CAPPluginReturnPromise),
    ]
    private var players: [String: AVAudioPlayer] = [:]
    private var files: [String: [URL]] = [:]
    private var timer: Timer?
    private let work = DispatchQueue(label: "femata.player", qos: .userInitiated)

    @objc func load(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.reject("id"); return }
        let ext = call.getString("ext") ?? "m4a"
        let tmp = FileManager.default.temporaryDirectory
        let made = { (data: Data) in
            let url = tmp.appendingPathComponent("play-\(id)-\(UUID().uuidString).\(ext)")
            do { try data.write(to: url) } catch { call.reject("write", "download"); return }
            self.prepare(id, url, call)
        }
        if let b64 = call.getString("data") {
            guard let data = Data(base64Encoded: b64) else { call.reject("data", "download"); return }
            work.async { made(data) }
        } else if let s = call.getString("url"), let url = URL(string: s) {
            if url.isFileURL { work.async { self.prepare(id, url, call, owned: false) }; return }
            URLSession.shared.dataTask(with: url) { data, res, _ in
                guard let data = data, (res as? HTTPURLResponse)?.statusCode ?? 200 < 400 else { call.reject("download", "download"); return }
                self.work.async { made(data) }
            }.resume()
        } else {
            call.reject("source", "download")
        }
    }

    private func prepare(_ id: String, _ url: URL, _ call: CAPPluginCall, owned: Bool = true) {
        var made: [URL] = owned ? [url] : []
        let playable: URL
        do {
            let file = try AVAudioFile(forReading: url)
            let db = Self.boost(file)
            if db >= 0.5, let louder = try? Self.louder(file, db: db) { playable = louder; made.append(louder) }
            else { playable = url }
        } catch {
            made.forEach { try? FileManager.default.removeItem(at: $0) }
            call.reject("undecodable", "undecodable")
            return
        }
        DispatchQueue.main.async {
            guard let p = try? AVAudioPlayer(contentsOf: playable) else {
                made.forEach { try? FileManager.default.removeItem(at: $0) }
                call.reject("undecodable", "undecodable"); return
            }
            p.delegate = self
            p.prepareToPlay()
            self.drop(id)
            self.players[id] = p
            self.files[id] = made
            call.resolve(["duration": p.duration])
        }
    }

    @objc func play(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let id = call.getString("id"), let p = self.players[id] else { call.reject("not loaded"); return }
            try? FemataAudio.configure()
            // One take at a time.
            for (other, q) in self.players where other != id && q.isPlaying {
                q.pause()
                self.notifyListeners("state", data: ["id": other, "time": q.currentTime, "playing": false])
            }
            p.play()
            self.tick()
            call.resolve()
        }
    }

    @objc func pause(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let id = call.getString("id"), let p = self.players[id] {
                p.pause()
                self.notifyListeners("state", data: ["id": id, "time": p.currentTime, "playing": false])
            }
            call.resolve()
        }
    }

    @objc func seek(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let id = call.getString("id"), let p = self.players[id] {
                p.currentTime = max(0, min(p.duration, call.getDouble("time") ?? 0))
                self.notifyListeners("state", data: ["id": id, "time": p.currentTime, "playing": p.isPlaying])
            }
            call.resolve()
        }
    }

    @objc func unload(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let id = call.getString("id") { self.drop(id) }
            call.resolve()
        }
    }

    private func drop(_ id: String) {
        players[id]?.stop()
        players[id] = nil
        files[id]?.forEach { try? FileManager.default.removeItem(at: $0) }
        files[id] = nil
    }

    /// Where the playing take is, four times a second.
    private func tick() {
        guard timer == nil else { return }
        let t = Timer(timeInterval: 0.25, repeats: true) { [weak self] _ in
            guard let self = self else { return }
            var any = false
            for (id, p) in self.players where p.isPlaying {
                any = true
                self.notifyListeners("state", data: ["id": id, "time": p.currentTime, "playing": true])
            }
            if !any { self.timer?.invalidate(); self.timer = nil }
        }
        RunLoop.main.add(t, forMode: .common)
        timer = t
    }

    public func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        guard let id = players.first(where: { $0.value === player })?.key else { return }
        player.currentTime = 0
        notifyListeners("state", data: ["id": id, "time": 0, "playing": false, "ended": true])
    }

    /// How many dB to add (loudness.ts boostFor): to -16 LUFS, within 0...24.
    static func boost(_ file: AVAudioFile) -> Double {
        let rate = file.processingFormat.sampleRate
        let sub = max(1, Int((rate * 0.1).rounded()))
        let chunk = AVAudioFrameCount(sub * 50)
        guard let buf = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: chunk) else { return 0 }
        var energy: [Double] = []
        file.framePosition = 0
        while file.framePosition < file.length {
            do { try file.read(into: buf, frameCount: chunk) } catch { break }
            let frames = Int(buf.frameLength)
            if frames == 0 { break }
            let blocks = frames / sub
            for b in 0..<blocks {
                var e = 0.0
                for c in 0..<Int(file.processingFormat.channelCount) {
                    guard let data = buf.floatChannelData?[c] else { continue }
                    var s: Float = 0
                    vDSP_svesq(data + b * sub, 1, &s, vDSP_Length(sub))
                    e += Double(s) / Double(sub)
                }
                energy.append(e)
            }
        }
        file.framePosition = 0
        if energy.isEmpty { return 0 }
        var blocks: [Double] = []
        if energy.count < 4 { blocks = [energy.reduce(0, +) / Double(energy.count)] }
        else { for b in 0...(energy.count - 4) { blocks.append((energy[b] + energy[b + 1] + energy[b + 2] + energy[b + 3]) / 4) } }
        let lufs = { (ms: Double) in -0.691 + 10 * log10(ms) }
        let audible = blocks.filter { $0 > 0 && lufs($0) > -70 }
        if audible.isEmpty { return 0 }
        let floor = lufs(audible.reduce(0, +) / Double(audible.count)) - 10
        let gated = audible.filter { lufs($0) > floor }
        let loud = lufs(gated.reduce(0, +) / Double(gated.count))
        return min(24, max(0, -16 - loud))
    }

    /// The take, db louder, peaks softly limited, as 16-bit PCM in a .caf.
    static func louder(_ file: AVAudioFile, db: Double) throws -> URL {
        let format = file.processingFormat
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("louder-\(UUID().uuidString).caf")
        let settings: [String: Any] = [
            AVFormatIDKey: Int(kAudioFormatLinearPCM),
            AVSampleRateKey: format.sampleRate,
            AVNumberOfChannelsKey: format.channelCount,
            AVLinearPCMBitDepthKey: 16,
            AVLinearPCMIsFloatKey: false,
            AVLinearPCMIsBigEndianKey: false,
        ]
        let out = try AVAudioFile(forWriting: url, settings: settings, commonFormat: .pcmFormatFloat32, interleaved: false)
        let gain = Float(pow(10, db / 20))
        let knee: Float = 0.89
        let chunk: AVAudioFrameCount = 48_000
        guard let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: chunk) else { throw NSError(domain: "femata", code: 1) }
        file.framePosition = 0
        while file.framePosition < file.length {
            try file.read(into: buf, frameCount: chunk)
            let frames = Int(buf.frameLength)
            if frames == 0 { break }
            for c in 0..<Int(format.channelCount) {
                guard let d = buf.floatChannelData?[c] else { continue }
                for i in 0..<frames {
                    var y = d[i] * gain
                    let m = abs(y)
                    if m > knee { y = (y < 0 ? -1 : 1) * (knee + (1 - knee) * tanh((m - knee) / (1 - knee))) }
                    d[i] = y
                }
            }
            try out.write(from: buf)
        }
        file.framePosition = 0
        return url
    }
}

/// The app's sound effects (chimes, the streak and league sounds), played
/// natively. They are still composed by the page's own code, but rendered
/// offline (no audio session) into a short WAV that is played here, on the
/// app's one session (src/lib/audio/engine.ts, nativeSound).
public class FemataSoundPlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate {
    public let identifier = "FemataSoundPlugin"
    public let jsName = "FemataSound"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
    ]
    private var playing: [AVAudioPlayer] = []

    @objc func play(_ call: CAPPluginCall) {
        guard let b64 = call.getString("wav"), let data = Data(base64Encoded: b64) else { call.reject("wav"); return }
        DispatchQueue.main.async {
            do {
                try FemataAudio.configure()
                let p = try AVAudioPlayer(data: data)
                p.delegate = self
                p.play()
                self.playing.append(p)
                call.resolve()
            } catch {
                call.reject("play")
            }
        }
    }

    public func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        playing.removeAll { $0 === player }
    }
}
