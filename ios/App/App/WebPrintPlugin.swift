import UIKit
import WebKit
import StoreKit
import Capacitor

/// Print / Save as PDF for the app. The in-app web view doesn't handle window.print(), so the page
/// asks for this instead: it opens the iOS print sheet for the current page (Share → Save to Files
/// gives a PDF).
@objc(WebPrintPlugin)
public class WebPrintPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WebPrintPlugin"
    public let jsName = "WebPrint"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "print", returnType: CAPPluginReturnPromise)
    ]

    @objc func print(_ call: CAPPluginCall) {
        let title = call.getString("title") ?? "MandalHisab"
        DispatchQueue.main.async {
            guard let webView = self.bridge?.webView else {
                call.reject("Printing isn't available")
                return
            }
            let info = UIPrintInfo(dictionary: nil)
            info.outputType = .general
            info.jobName = title
            let controller = UIPrintInteractionController.shared
            controller.printInfo = info
            controller.printFormatter = webView.viewPrintFormatter()
            let done: UIPrintInteractionController.CompletionHandler = { _, completed, error in
                if let error = error {
                    call.reject(error.localizedDescription)
                } else {
                    call.resolve(["completed": completed])
                }
            }
            if UIDevice.current.userInterfaceIdiom == .pad, let view = self.bridge?.viewController?.view {
                let anchor = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
                controller.present(from: anchor, in: view, animated: true, completionHandler: done)
            } else {
                controller.present(animated: true, completionHandler: done)
            }
        }
    }
}

/// The shortcuts shown when the app's icon is pressed and held. The page sets them (in the app's
/// language, for the person's own Mandal: src/lib/app-shortcuts.ts); a tap is handled in SceneDelegate.
@objc(AppShortcutsPlugin)
public class AppShortcutsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppShortcutsPlugin"
    public let jsName = "AppShortcuts"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise)
    ]
    static let site = "https://mandalhisab.com"
    private static let icons = ["collect": "indianrupeesign.circle", "upad": "banknote", "paid": "paperplane", "spend": "plus.circle", "shot": "doc.viewfinder"]

    @objc func set(_ call: CAPPluginCall) {
        let items = call.getArray("items", JSObject.self) ?? []
        let shortcuts = items.prefix(4).compactMap { item -> UIApplicationShortcutItem? in
            // only pages of this app
            guard let id = item["id"] as? String, let label = item["label"] as? String, let path = item["path"] as? String,
                  path.hasPrefix("/"), !path.hasPrefix("//") else { return nil }
            let icon = AppShortcutsPlugin.icons[id].map { UIApplicationShortcutIcon(systemImageName: $0) }
            return UIApplicationShortcutItem(type: id, localizedTitle: label, localizedSubtitle: nil, icon: icon, userInfo: ["path": path as NSString])
        }
        DispatchQueue.main.async {
            UIApplication.shared.shortcutItems = shortcuts
            call.resolve()
        }
    }

    /// The address a shortcut opens.
    static func url(for item: UIApplicationShortcutItem) -> URL? {
        guard let path = item.userInfo?["path"] as? String else { return nil }
        return URL(string: site + path)
    }
}

/// Apple's own rating card. When to ask is decided by the page (src/lib/app-review.ts); whether it
/// really shows is up to the App Store (three times a year at most), which doesn't say.
@objc(AppReviewPlugin)
public class AppReviewPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppReviewPlugin"
    public let jsName = "AppReview"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "ask", returnType: CAPPluginReturnPromise)
    ]

    @objc func ask(_ call: CAPPluginCall) {
        call.resolve()
        DispatchQueue.main.async {
            guard let scene = self.bridge?.webView?.window?.windowScene else { return }
            if #available(iOS 16.0, *) {
                AppStore.requestReview(in: scene)
            } else {
                SKStoreReviewController.requestReview(in: scene)
            }
        }
    }
}

/// The app's web view controller: registers the app's own plugins (set in Main.storyboard).
class AppViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(WebPrintPlugin())
        bridge?.registerPluginInstance(AppShortcutsPlugin())
        bridge?.registerPluginInstance(AppReviewPlugin())
    }
}
