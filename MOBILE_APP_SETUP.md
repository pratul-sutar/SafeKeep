# Keepsake — iOS & Android Production Release Guide

Keepsake ships as both:
1. **Installable iOS & Android Web App (PWA)** — zero app store wait, works immediately once published on HTTPS.
2. **Native App Store (`.ipa`) & Google Play (`.aab` / `.apk`) Apps** via **Capacitor** (wraps the exact `dist/` production build with no rewrite).

---

## 1. Pre-launch Checklist (Required for All Guests)

1. **Publish the live HTTPS URL** using the **Publish** button in AI Studio.
2. **Publish Google OAuth consent screen** so any family member can sign in without the 7-day expiry or "Access blocked" error:
   - Open: `https://console.cloud.google.com/auth/audience?project=gen-lang-client-0352826879`
   - Click **Publish app** (switches from *Testing* to *In production*; supports up to 100 unverified Google accounts) — or add specific guest Gmail addresses under **Test users**.
3. **Add your live domain** under Firebase Auth → Authorized domains (if publishing to a custom domain).
4. **Publish face & album indexes to Google Drive** (Admin tab):
   - Open **Admin → Face indexing & publishing**, run **Accurate (1400px)** scan, rename/merge/hide faces.
   - Click **Download Drive index (3 files)** and upload `index.json`, `faces.json`, and `people.bin` to the root of your shared Google Drive folder.
   - Optionally download `config.json` from Admin and upload it to the same root folder so every phone loads the same events, title, and report contact.

---

## 2. Option A — Installable PWA (Ready Right Now)

Once published on HTTPS:
- **iPhone / iPad (Safari):** Open the shared link → tap **Install on iOS** (or **Share → Add to Home Screen**).
- **Android (Chrome):** Open the shared link → tap **Install App** (or **Menu ⋮ → Install app**).

---

## 3. Option B — Native iOS & Android Apps (Capacitor)

Export this repository to GitHub (or local machine), then run:

```bash
npm install
npm run build

# Install Capacitor CLI & native platforms
npm install @capacitor/core
npm install -D @capacitor/cli @capacitor/ios @capacitor/android

# Generate native Xcode & Android Studio projects using capacitor.config.ts
npx cap add ios
npx cap add android
npx cap sync
```

### Android Studio (`.apk` / Google Play `.aab`)
1. Run `npx cap open android`.
2. In `android/app/src/main/AndroidManifest.xml`, ensure these permissions exist:
   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   <uses-permission android:name="android.permission.CAMERA" />
   ```
3. Build via **Build → Generate Signed Bundle / APK**.

### Xcode (TestFlight / Apple App Store `.ipa`)
1. On a Mac, run `npx cap open ios`.
2. In `ios/App/App/Info.plist`, add these required privacy strings:
   ```xml
   <key>NSCameraUsageDescription</key>
   <string>Used only on your device to match your selfie with wedding photos.</string>
   <key>NSPhotoLibraryUsageDescription</key>
   <string>Used only when you pick a selfie photo from your library to find your wedding photos.</string>
   <key>NSPhotoLibraryAddUsageDescription</key>
   <string>Allows saving downloaded wedding photos and videos to your Photos library.</string>
   ```
3. Select your Apple Developer Team → **Product → Archive** → distribute to **TestFlight** or the **App Store**.

### Rebuilding after future web changes
```bash
npm run build && npx cap sync
```

> **Google Sign-In inside native WebViews:** For App Store / Google Play builds using Capacitor, Google blocks OAuth pop-ups inside embedded WebViews (`disallowed_useragent`). Switch sign-in in native wrappers to `@codetrix-studio/capacitor-google-auth` or `@capgo/capacitor-social-login` with your native iOS & Android OAuth Client IDs from project `gen-lang-client-0352826879`.
