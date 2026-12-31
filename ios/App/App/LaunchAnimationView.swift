import UIKit
import WebKit
import ImageIO

/// The opening animation: over the page while it loads, the logo turns 3D, a page turns and the pen
/// writes ₹ (Assets: LaunchLogo, 1.7 s, its first and last frames are the flat logo). It lies exactly on
/// top of the launch screen's picture (Splash; SplashPlain is the same picture without the logo), so one
/// becomes the other, and goes away once it has played and the page has loaded. A tap ends it early when
/// the page is ready.
///
/// With Reduce Motion on, or if the animation can't be read, only the still launch picture is shown:
/// nothing here may keep the app from opening.
final class LaunchAnimationView: UIView {
    /// never longer than this, however slow the page
    private static let longest: TimeInterval = 15
    /// a page that hands over to another one right away (e.g. to the offline page) isn't the one to show
    private static let settle: TimeInterval = 0.15
    private static let framesPerSecond = 30.0

    // The launch picture is 2732 x 2732 and fills the screen; where the animation's frame lies in it.
    private static let pictureSide: CGFloat = 2732
    private static let frameSide: CGFloat = 1071.47
    private static let frameMiddleY: CGFloat = 1237.93

    private let picture = UIImageView()
    private let logo = CALayer()
    private let decoding = DispatchQueue(label: "launch-animation", qos: .userInteractive)

    private var source: CGImageSource?
    private var frames = 0
    private var link: CADisplayLink?
    private var startedAt: CFTimeInterval = 0
    private var asked = 0
    private var busy = false

    private var loading: NSKeyValueObservation?
    private var loadedCheck: DispatchWorkItem?
    private var played = false
    private var loaded = false
    private var ending = false

    /// Cover `window` and start.
    static func show(in window: UIWindow, over webView: WKWebView?) {
        let view = LaunchAnimationView(frame: window.bounds)
        view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        window.addSubview(view)
        view.begin(watching: webView)
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor(red: 0x5E / 255, green: 0x36 / 255, blue: 0xD3 / 255, alpha: 1)
        clipsToBounds = true
        isAccessibilityElement = true
        accessibilityLabel = "MandalHisab"
        picture.contentMode = .scaleAspectFill
        picture.image = UIImage(named: "Splash")
        addSubview(picture)
        logo.contentsGravity = .resizeAspect
        layer.addSublayer(logo)
        addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(skip)))
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        picture.frame = bounds
        let scale = max(bounds.width, bounds.height) / LaunchAnimationView.pictureSide
        let side = LaunchAnimationView.frameSide * scale
        let middleY = bounds.midY + (LaunchAnimationView.frameMiddleY - LaunchAnimationView.pictureSide / 2) * scale
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        logo.frame = CGRect(x: bounds.midX - side / 2, y: middleY - side / 2, width: side, height: side)
        CATransaction.commit()
    }

    private func begin(watching webView: WKWebView?) {
        DispatchQueue.main.asyncAfter(deadline: .now() + LaunchAnimationView.longest) { [weak self] in
            self?.end()
        }
        if let webView = webView {
            loading = webView.observe(\.isLoading, options: [.new]) { [weak self] web, _ in
                let isLoading = web.isLoading
                DispatchQueue.main.async { self?.pageLoading(isLoading) }
            }
        } else {
            loaded = true
        }

        guard !UIAccessibility.isReduceMotionEnabled,
              let plain = UIImage(named: "SplashPlain"),
              let data = NSDataAsset(name: "LaunchLogo")?.data,
              let source = CGImageSourceCreateWithData(data as CFData, nil),
              CGImageSourceGetCount(source) > 1,
              let first = LaunchAnimationView.frame(0, of: source) else {
            played = true
            return
        }
        self.source = source
        frames = CGImageSourceGetCount(source)
        // the same picture, with the logo now on its own layer
        picture.image = plain
        draw(first)
        let link = CADisplayLink(target: self, selector: #selector(tick(_:)))
        link.add(to: .main, forMode: .common)
        self.link = link
    }

    private static func frame(_ index: Int, of source: CGImageSource) -> CGImage? {
        CGImageSourceCreateImageAtIndex(source, index, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary)
    }

    private func draw(_ image: CGImage) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        logo.contents = image
        CATransaction.commit()
    }

    /// Shows the frame for this moment; a slow phone skips frames instead of falling behind.
    @objc private func tick(_ link: CADisplayLink) {
        guard let source = source else { return }
        if startedAt == 0 { startedAt = link.timestamp }
        let index = min(frames - 1, Int((link.timestamp - startedAt) * LaunchAnimationView.framesPerSecond))
        guard index != asked, !busy else { return }
        asked = index
        busy = true
        let last = index == frames - 1
        decoding.async { [weak self] in
            let image = LaunchAnimationView.frame(index, of: source)
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.busy = false
                if let image = image { self.draw(image) }
                if last {
                    self.link?.invalidate()
                    self.link = nil
                    self.played = true
                    self.endIfReady()
                }
            }
        }
    }

    private func pageLoading(_ isLoading: Bool) {
        loadedCheck?.cancel()
        loadedCheck = nil
        guard !isLoading else {
            loaded = false
            return
        }
        let check = DispatchWorkItem { [weak self] in
            self?.loaded = true
            self?.endIfReady()
        }
        loadedCheck = check
        DispatchQueue.main.asyncAfter(deadline: .now() + LaunchAnimationView.settle, execute: check)
    }

    @objc private func skip() {
        played = true
        endIfReady()
    }

    private func endIfReady() {
        if played, loaded { end() }
    }

    private func end() {
        guard !ending else { return }
        ending = true
        link?.invalidate()
        link = nil
        loading?.invalidate()
        loading = nil
        loadedCheck?.cancel()
        isUserInteractionEnabled = false
        UIView.animate(withDuration: 0.25, animations: { self.alpha = 0 }, completion: { _ in self.removeFromSuperview() })
    }
}
