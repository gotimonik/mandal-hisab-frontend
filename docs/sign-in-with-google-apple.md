# Sign in with Google and Apple — setup

The code is in place (backend `POST /auth/oauth`, frontend `src/features/auth/social-sign-in.tsx`).
A button only shows once its IDs are set, so nothing changes for users until you finish these steps.

| Where | Google | Apple |
|---|---|---|
| Website | Google's own button (popup) | Sign in with Apple JS (popup) |
| Android app | Native Google account sheet | — (not offered) |
| iPhone app | Native Google sign-in | Native Sign in with Apple |

How an account is chosen: the account already linked to that Google / Apple ID → otherwise the
account with the same **verified** email (it gets linked) → otherwise a new account. New accounts
are verified straight away; "Forgot password" lets them add a password later.

---

## 1. Google Cloud Console

Use the Google Cloud project that already holds the app's Firebase setup.

1. **APIs & Services → OAuth consent screen**: User type **External**, app name *MandalHisab*,
   your support email, privacy policy and terms links. Publish it (Testing mode only lets listed
   test users sign in).
2. **Credentials → Create OAuth client ID → Web application** ("MandalHisab web")
   - Authorized JavaScript origins: `https://mandalhisab.com` and `http://localhost:3000`
   - This is the **Web client ID**. The website *and* the Android app use it.
3. **Create OAuth client ID → Android**, one per signing key, package `com.mandalhisab.app`:
   - Play App Signing key: Play Console → *Test and release → App integrity → App signing key
     certificate* → SHA-1
   - Upload key (the release keystore you build with): `keytool -list -v -keystore <your.jks>`
   - Debug key: `cd android && ./gradlew signingReport`
   (No client ID from these goes in the code — they only let the app ask Google.)
4. **Create OAuth client ID → iOS**, bundle ID `com.mandalhisab.app` → the **iOS client ID**.
   Note its *iOS URL scheme* (`com.googleusercontent.apps.…`, the reversed client ID).
5. In `ios/App/App/Info.plist` add the iOS URL scheme (Google sends the person back to the app
   through it):

   ```xml
   <key>CFBundleURLTypes</key>
   <array>
     <dict>
       <key>CFBundleURLSchemes</key>
       <array>
         <string>com.googleusercontent.apps.YOUR-IOS-CLIENT-ID-PART</string>
       </array>
     </dict>
   </array>
   ```

## 2. Apple Developer

1. **Identifiers → App IDs → `com.mandalhisab.app`**: tick **Sign in with Apple** → Save.
   Re-download / let Xcode refresh the provisioning profiles (the app now has the
   `com.apple.developer.applesignin` entitlement in `ios/App/App/App.entitlements`).
2. **Identifiers → + → Services IDs** (for the website), e.g. `com.mandalhisab.web`:
   tick **Sign in with Apple → Configure** → primary App ID `com.mandalhisab.app`,
   domain `mandalhisab.com`, return URLs `https://mandalhisab.com/login` and `https://mandalhisab.com/register`
   (Apple's popup only hands its answer back to the page it was opened from).
   This Services ID is what the website uses.

## 3. Environment variables

Backend (Vercel → mandal-hisab-backend → Settings → Environment Variables):

```
GOOGLE_CLIENT_IDS=<Web client ID>,<iOS client ID>
APPLE_CLIENT_IDS=com.mandalhisab.app,com.mandalhisab.web
```

Frontend (Vercel → mandal-hisab-frontend), and `.env.local` for local work:

```
NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID=<Web client ID>
NEXT_PUBLIC_GOOGLE_IOS_CLIENT_ID=<iOS client ID>
NEXT_PUBLIC_APPLE_SERVICES_ID=com.mandalhisab.web
```

`NEXT_PUBLIC_*` values are built into the site: redeploy the frontend after setting them.

## 4. Apps

```
npm install
npm run cap:sync        # adds the sign-in plugin to the Android and iOS projects
```

Then build new Android / iOS releases. The website change goes live on deploy, but the
**native** Google / Apple buttons only appear in app builds that include the plugin; older
installed apps keep showing email sign-in only.

## 5. Check

- Website: sign in with Google and with Apple; sign up with a new Google account.
- Android (release build from Play internal testing): Continue with Google. Error
  `[28444] Developer console is not set up correctly` = a missing SHA-1 / package in step 1.3.
- iPhone: Continue with Apple and Continue with Google.

## App Store note

Apps that let people create an account must also let them **delete it in the app**
(App Store guideline 5.1.1(v)). MandalHisab doesn't have that yet — needed before the iOS review.
