import UIKit
import UserNotifications
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        // AppViewController (WebPrintPlugin.swift) registers the app's own plugins, e.g. printing
        let page = AppViewController()
        window?.rootViewController = page
        window?.makeKeyAndVisible()
        // the opening animation, over the page while it loads
        if let window = window { LaunchAnimationView.show(in: window, over: page.webView) }

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)

        // The app was opened by a shortcut on its icon. Its plugins aren't loaded yet: wait for the
        // first screen, as SceneDelegateProxy does for links.
        if let item = connectionOptions.shortcutItem {
            var token: NSObjectProtocol?
            token = NotificationCenter.default.addObserver(forName: .capacitorViewDidAppear, object: nil, queue: .main) { [weak self] _ in
                if let token = token {
                    NotificationCenter.default.removeObserver(token)
                }
                self?.open(item)
            }
        }
    }

    // A shortcut on the app's icon, with the app already running
    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(open(shortcutItem))
    }

    /// Hands the shortcut's address to the page like a link that opened the app ("appUrlOpen").
    @discardableResult
    private func open(_ item: UIApplicationShortcutItem) -> Bool {
        guard let url = AppShortcutsPlugin.url(for: item) else { return false }
        let object: [String: Any] = ["url": url, "options": [UIApplication.OpenURLOptionsKey: Any]()]
        NotificationCenter.default.post(name: .capacitorOpenURL, object: object)
        return true
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }

    // Opening the app clears the red number on its icon (the bell inside the app still shows
    // what's unread). iOS never clears it by itself; the next push sets it again.
    func sceneDidBecomeActive(_ scene: UIScene) {
        if #available(iOS 16.0, *) {
            UNUserNotificationCenter.current().setBadgeCount(0) { _ in }
        } else {
            UIApplication.shared.applicationIconBadgeNumber = 0
        }
    }
}
