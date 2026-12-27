# Kestrel · banking-style wallet (concept app)

![CI](https://github.com/Taje-P-A-Thomas/kestrel-wallet/actions/workflows/ci.yml/badge.svg)

A secure-feeling money app for **Android, iPhone and web** from one React Native codebase: biometric login, live balance, spending insights, card controls and a full send-money flow.
Concept project by **Taje Thomas**. All accounts, cards, people and transactions are demo data. **No real money moves.**

| Home | Insights | Send money |
|---|---|---|
| ![Home](docs/screenshots/03-home.png) | ![Insights](docs/screenshots/04-insights.png) | ![Review](docs/screenshots/08-review.png) |

## Features
- **Design:** Sharp, ledger-like style with even-width figures and a new falcon-wing K logo. New app icon, splash screen and web icon to match (Dec 2026).
- **Motion:** screens slide in, lists and cards ease in one after another, and buttons spring under your finger. The balance counts up when the home screen opens.
- **Accessibility:** every text colour meets WCAG AA contrast, every input, switch and photo has a label a screen reader can read, tap targets are at least 32 points, and no text is smaller than 11 points. Checked with axe-core during development.
- **Biometric login**: Face ID / Touch ID / fingerprint (expo-local-authentication) with a 4-digit PIN fallback; wrong PINs shake
- **PIN stored in the iOS Keychain / Android Keystore** (expo-secure-store); auto-lock after 1 minute in the background; lock button
- **Home**: balance with hide/show, money in/out this month, savings vault with goal progress, 14-day spending chart, recent activity
- **Send money flow**: pick a contact → amount keypad with balance check → review with note → approve with biometrics or PIN → animated success
- **Activity**: search, filters (in/out/category), grouped by day with daily totals, transaction receipts you can share
- **Insights**: spending donut by category, budgets that turn amber then red, 6-month bar chart, month switcher
- **Card**: card that flips to reveal details after biometric check, freeze, online and contactless toggles, monthly limit
- Everything persists on the device

## Tech
| Layer | Choice |
|---|---|
| App | React Native 0.88, Expo SDK 58, TypeScript (strict) |
| Navigation | Expo Router: tabs + modals, gated by a `LockGate` |
| Security | expo-local-authentication, expo-secure-store, AppState auto-lock |
| Charts | Hand-built with react-native-svg (donut, bars, smooth area) |
| State | React context store, AsyncStorage persistence, deterministic seed data |
| Polish | expo-haptics, expo-linear-gradient, Animated card flip and success |
| Builds | GitHub Actions APK workflow, EAS profiles, static web export |

## Architecture
```
LockGate ── no PIN ──► Setup (name, PIN, biometrics)
   │──── locked ─────► Lock (biometrics → PIN)
   └──── unlocked ───► Tabs: Home · Activity · Insights · Card
                         + modals: Send, Add money · Receipt
WalletProvider (store.tsx)
   balance · savings · transactions · card · security settings
   send() / addMoney() / moveToSavings() / confirmWithBiometrics()
```

## Run it
```bash
npm install
npx expo start          # Expo Go on Android or iPhone (biometrics work on a real device)
npx expo start --web    # web uses the PIN only
```

## Installable builds
- **Android APK**: `.github/workflows/android-apk.yml` builds one on every push to `main` (see the `latest-apk` release).
- EAS: `npx eas-cli@latest build -p android --profile preview`, or `-p ios` with an Apple Developer account.

## Try it on any phone

Anyone can use the web version on an iPhone or Android phone, with nothing to install: open https://kestrel-wallet.vercel.app in Safari or Chrome, then tap **Share > Add to Home Screen** (iPhone) or **Install app** (Android). It then opens full screen from its own icon, like an installed app.

On Android you can also install the real app: download it from https://taje-app-downloads.vercel.app, open the file and tap **Install**.

## Expo Go on your own phones, with no computer running

`.github/workflows/expo-go.yml` publishes the app to your Expo account on every push to `main`, for Android and iPhone. It needs one repository secret, `EXPO_TOKEN`, an access token made at expo.dev under **Account settings > Access tokens**. Until that secret exists, the workflow does nothing.

After a run, open its summary on the **Actions** tab and scan the code for your phone with Expo Go (Android) or the Camera app (iPhone). Expo Go has to be signed in to the same Expo account, because since May 2026 it only opens your own projects.

## On an iPhone

The app is built for iOS as well as Android (bundle id in `app.json`). There is no Mac needed for either route.

**1. Free, for trying it out: Expo Go**

1. Install **Expo Go** from the App Store on the iPhone.
2. On a computer with Node.js, on the same Wi-Fi as the phone:
   ```bash
   npm ci
   npx expo start
   ```
3. On a physical iPhone, Expo Go only opens projects from the Expo account it is signed in to. So sign in to Expo Go with your Expo account, and run `npx expo login` with the same account on the computer before `npx expo start`.
4. Scan the QR code with the iPhone camera. The app opens in Expo Go and runs while the computer is on.

Expo Go is for the developer's own testing: it can't share the app with other people.

Face ID works in Expo Go and in a full build.

**2. A real installable iPhone app: EAS Build**

This needs a free Expo account and an Apple Developer Program membership (US$99 a year). Expo's free plan includes 15 iOS builds a month, built in Expo's cloud.

```bash
npm install -g eas-cli
eas login
eas init
eas device:create        # register the iPhone for test installs
eas build -p ios --profile preview
```

`eas build` asks you to sign in to your Apple developer account and creates the certificates. When the build finishes, open its link on the iPhone to install. For TestFlight or the App Store, use `--profile production` and then `eas submit -p ios`.

## Checks
`npm test` runs the unit tests, `npm run lint` and `npm run format:check` run ESLint and Prettier, and `npm run typecheck` runs TypeScript.
GitHub Actions runs all four on every push to main (the CI badge above).

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).
