# MandalHisab iOS & Android apps (Capacitor)

The apps are a native shell around the web app: they open the Next.js site, so every feature
works the same and nothing secret ships inside the app. Native projects: `../ios`, `../android`.

## First time (after pulling)

```bash
npm install          # installs Capacitor (needs to run on your Mac, not in a VM)
npm run cap:sync     # copies capacitor.config into ios/ and android/
```

## Run it

| What the app opens | Command, then |
|---|---|
| Live site (https://mandalhisab.com) | `npm run cap:sync` |
| Your `npm run dev` in the **Android emulator** | `npm run cap:sync:android-local` |
| Your `npm run dev` in the **iOS simulator** | `npm run cap:sync:ios-local` |
| Your `npm run dev` on a **real phone** (same Wi-Fi) | `CAP_SERVER_URL=http://<your-mac-ip>:3000 npx cap sync` and start dev with `next dev -H 0.0.0.0` |

- **Android**: `npm run cap:android` → Android Studio → pick an emulator or phone → ▶ Run.
  Debug builds allow `http://` (for local dev); release builds are HTTPS-only.
- **iOS**: `npm run cap:ios` → Xcode → target **App** → Signing & Capabilities → choose your Team
  (a free Apple ID works for your own iPhone) → pick a simulator or phone → ▶ Run.
  Swift Package Manager is used, so no CocoaPods is needed.

Run the matching `cap:sync…` again whenever you switch between live and local.
Web changes (pages, features) need no rebuild — the app loads them from the site.

## Icons & splash

The logo is an open khata: ₹ on the left page and a gold pen writing on the right, on indigo to purple (`#4F46E5` → `#5B21B6`, pen `#FFC23C`).
Masters: `mobile/assets/logo*.svg`, and `mobile/assets/logo-full-colour.png` (transparent).
In the web app: `src/components/app/logo-mark.tsx`. Store uploads: `MH-store-assets`.

- iOS: `AppIcon.appiconset` has the normal, dark and tinted (iOS 18) icons; `Splash.imageset` the launch picture.
- Android: `mipmap-*` icons, `drawable/ic_launcher_monochrome.xml` (themed icon), `drawable/splash_icon.xml` + `drawable-xxxhdpi/splash_logo.png`
  (Android 12+ launch screen), `drawable*/splash.png` (older Android), `drawable/ic_stat_notify.xml` (notifications).

**Opening animation** (1.7 s): `android/…/LaunchAnimation.java` with `res/raw/launch_logo.webp`, and
`ios/App/App/LaunchAnimationView.swift` with `LaunchLogo` and `SplashPlain` in the assets. Both cover the page until it has
loaded (15 s at most) and show only the still logo when the phone has animations turned off. Capacitor's own launch
splash is off (`launchShowDuration: 0`), so run `npm run cap:sync` after changing `capacitor.config.ts`.

Don't run `npx @capacitor/assets generate`: it would drop the dark, tinted and themed icons.

## App-only code

`src/components/app/native-shell.tsx` (Android back button, status bar colour). It does nothing on the website.

**Asking for a rating** (`src/lib/app-review.ts`; native: `AppReviewPlugin.java`, and `AppReviewPlugin` in
`WebPrintPlugin.swift`): the phone's own rating card, after a week of real use and just after something went
well. Apple and Google decide whether it shows, so it may not appear while testing. Never call it from a
button: "Rate MandalHisab" on the Account page opens the store instead.
