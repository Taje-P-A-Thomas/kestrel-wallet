# Kestrel · banking-style wallet (concept app)

![CI](https://github.com/Taje-P-A-Thomas/kestrel-wallet/actions/workflows/ci.yml/badge.svg)

A secure-feeling money app for **Android, iPhone and web** from one React Native codebase, now **full stack**: Kestrel accounts, a double-entry ledger in Postgres, sending and requesting money between users, server-side history search and insights, card controls stored on the server, and an admin view. Biometric login and the PIN lock stay on the device.
Concept project. Designed and Developed by Tajé Pierre André Thomas. All accounts, cards, people and transactions are demo data, clearly labelled. **No real money moves, and it is not a bank**: the optional PayPal top-up runs on PayPal's test sandbox only.

## Screenshots

From the live web version, December 2026.

| Welcome | PIN lock |
|---|---|
| ![Welcome: one-tap demo wallet, sign in or use offline](docs/screenshots/welcome.jpg) | ![PIN lock after signing in to the demo wallet](docs/screenshots/pin-lock.jpg) |
| Welcome: one-tap demo wallet, sign in or use offline | PIN lock after signing in to the demo wallet |

On a phone:

| Home | Insights | Send money |
|---|---|---|
| ![Home](docs/screenshots/03-home.png) | ![Insights](docs/screenshots/04-insights.png) | ![Review](docs/screenshots/08-review.png) |

## Features
- **Design:** Sharp, ledger-like style with even-width figures and a new falcon-wing K logo. New app icon, splash screen and web icon to match (Dec 2026).
- **Motion:** screens slide in, lists and cards ease in one after another, and buttons spring under your finger. The balance counts up when the home screen opens.
- **Accessibility:** every text colour meets WCAG AA contrast, every input, switch and photo has a label a screen reader can read, tap targets are at least 32 points (44 on the account, request, admin and card-control buttons), and no text is smaller than 11 points. Checked with axe-core during development.
- **Biometric login**: Face ID / Touch ID / fingerprint (expo-local-authentication) with a 4-digit PIN fallback; wrong PINs shake
- **PIN stored in the iOS Keychain / Android Keystore** (expo-secure-store); auto-lock after 1 minute in the background; lock button
- **Home**: balance with hide/show, money in/out this month, savings vault with goal progress, 14-day spending chart, recent activity
- **Add money**: amount keypad, from the demo debit card, or from PayPal's test sandbox when it's switched on (see below)
- **Send money flow**: pick a contact → amount keypad with balance check → review with note → approve with biometrics or PIN → animated success
- **Activity**: search, filters (in/out/category), grouped by day with daily totals, transaction receipts you can share
- **Insights**: spending donut by category, budgets that turn amber then red, 6-month bar chart, month switcher
- **Card**: card that flips to reveal details after biometric check, freeze, online and contactless toggles, monthly limit
- **Kestrel accounts (new)**: sign up with email and password, sign in, sign out, or one tap into the shared **demo account**. You can still keep a wallet on this phone only, with no account.
- **Real money rules on the server (new)**: balances are the sum of a double-entry ledger; sends lock both accounts and check the balance, and an idempotency key means a double tap can never send twice. 24-hour send limit, per-transfer limit, no paying yourself.
- **Send by @handle or email, and request money (new)**: requests show up on the other person's home screen to pay or decline. The sample people in the demo pay small requests at once.
- **Server-side history and insights (new)**: search and filters run in Postgres, a page at a time; insights (categories, budgets, 6 months, 14 days) are summed from the ledger in your own time zone.
- **Card controls on the server (new)**: freeze, online, contactless and the monthly limit are saved per account, and a test card payment is approved or declined by those rules.
- **Admin view (new)**: ledger check, recent transfers to flag for review or reverse, and the users list. The demo account gets a sandboxed copy that only shows the demo and the sample people.
- **Offline-friendly**: if the server can't be reached, signed-in users see the last copy saved on the phone ("Offline: showing what was saved on this phone"), and the phone-only wallet works exactly as before.
- **Colour with meaning**: lime for the one main action on each screen, green for done, amber for waiting or needs a look, red only for errors and actions that can't be undone, quiet greys for everything else.

## Tech
| Layer | Choice |
|---|---|
| App | React Native 0.88, Expo SDK 58, TypeScript (strict) |
| Navigation | Expo Router: tabs + modals, gated by a `LockGate` |
| Security | expo-local-authentication, expo-secure-store, AppState auto-lock |
| Charts | Hand-built with react-native-svg (donut, bars, smooth area) |
| State | React context stores: `WalletProvider` (PIN, biometrics, the phone-only wallet) and `AccountProvider` (session, server snapshot); `useBank()` gives screens one view of either |
| Server | Vercel functions in `api/` (TypeScript, Web `Request`/`Response`), shared code in `server/`, `pg` driver |
| Database | Postgres (free Neon on Vercel), schema created on first use, parameterised SQL only |
| Auth | scrypt password hashes with a per-user salt, 32-byte session tokens stored only as SHA-256 hashes, 30-day sessions, sign-in rate limit per IP |
| Polish | expo-haptics, expo-linear-gradient, Animated card flip and success |
| Builds | GitHub Actions APK workflow, EAS profiles, static web export |

## Pay with PayPal (test sandbox)

**Add money** can also offer **Pay with PayPal (test sandbox)** beside the demo debit card. It is a **test only**: it runs on PayPal's sandbox, where no real money moves, and every PayPal screen says so. The demo debit card stays the default, and when no PayPal client ID is set the app works exactly as before.

- **Amounts:** the wallet is in US dollars, like PayPal, so the amount you type is the amount PayPal charges.
- **On the web preview:** PayPal's own buttons appear on the Add money screen. After PayPal captures the test payment, the preview's server checks it with PayPal, then the money is added to the balance.
- **On a phone:** tapping **Add with PayPal (test)** opens the web preview's PayPal page (`/paypal-checkout`) in the browser. After paying, the page sends you back into the app through its link scheme (`kestrel://paypal-return`), unlocks with your PIN or biometrics if it locked meanwhile, then checks the payment and adds the money. The web PayPal page shows no wallet data, so it isn't behind the PIN. The web preview's address is one constant, `WEB_PREVIEW_URL` in `src/lib/paypal.ts`. The phone shows the PayPal option when the build has the client ID or when the web preview's `/api/paypal-config` says PayPal is on.
- **Server check:** `api/paypal-verify.ts` is a Vercel function that sits next to the static web export. It asks PayPal's sandbox API whether the order is COMPLETED, in US dollars, for the exact amount and for this top-up's reference. Without `PAYPAL_CLIENT_SECRET`, or if PayPal can't be reached, the payment is still added but its receipt says **PayPal sandbox test, not server-checked**. Each PayPal order id adds money once only.

| Variable | Where | What it does |
|---|---|---|
| `NEXT_PUBLIC_PAYPAL_CLIENT_ID` | Vercel (build time) | Public client ID of a PayPal sandbox app. `npm run build:web` passes it to Expo as `EXPO_PUBLIC_PAYPAL_CLIENT_ID`. Empty means no PayPal option. |
| `EXPO_PUBLIC_PAYPAL_CLIENT_ID` | local builds | The same client ID, set directly. |
| `PAYPAL_CLIENT_SECRET` | Vercel (server only) | Lets `api/paypal-verify` ask PayPal about a payment. Never put it in the app. |
| `PAYPAL_ENV` | Vercel | Leave unset for the sandbox. |

See `.env.example`. After changing a variable on Vercel, redeploy so the web build picks it up.

**To test it:** at [developer.paypal.com](https://developer.paypal.com) open **Testing Tools > Sandbox Accounts**, use the sandbox **Personal** (buyer) account's email and password (or create one), and pay with that on the PayPal screen. Never use a real PayPal account.

## Architecture
```
 Phone app / web app (Expo Router)                Vercel                         Postgres (Neon)
 ┌──────────────────────────────┐   HTTPS + Bearer ┌────────────────────────┐  pg  ┌──────────────────┐
 │ LockGate (PIN, biometrics)   │ ───────────────► │ api/*.ts functions     │ ───► │ users, sessions  │
 │ useBank(): server or phone   │ ◄─────────────── │ server/ (rules, SQL)   │      │ accounts, journal│
 │ AccountProvider (session,    │   JSON, cents    │ PayPal sandbox check   │      │ entries, cards   │
 │   snapshot saved on phone)   │                  └────────────────────────┘      │ money_requests   │
 │ WalletProvider (phone-only)  │                                                  └──────────────────┘
 └──────────────────────────────┘
```
- On the web the app calls the same site (`/api/...`); on a phone it calls the live web address (`WEB_PREVIEW_URL` in `src/lib/paypal.ts`). Every call has a timeout.
- If the server can't be reached, or has no `DATABASE_URL` (it answers 503), the app says so in one line and keeps working on the phone.
- The PIN and biometrics never leave the device. The server knows only the session token's hash.

### Data model
| Table | What it holds |
|---|---|
| `users` | email (unique, lower case), @handle (unique), name, scrypt password hash, role (`user`/`admin`), kind (`person`, `demo`, `sample`) |
| `sessions` | SHA-256 of the session token, user, 30-day expiry |
| `auth_attempts` | sign-in and sign-up tries per IP, for the rate limit (10 per 10 minutes; demo 30) |
| `accounts` | each user's `main` and `savings` account, plus two system accounts (`funding` for demo top-ups, `merchants` for card spending). US dollars only |
| `journal` | one money movement: kind (transfer, topup, spend, savings, reversal, …), title, category, note, status, idempotency key (unique per sender), PayPal order id (unique), flag |
| `entries` | the cents a journal moves in or out of each account. Every journal's entries add up to zero; **a balance is always the sum of its entries, never a stored number** |
| `cards` | frozen, online, contactless, monthly limit |
| `money_requests` | who asks whom, amount, note, status (pending, paid, declined, cancelled), the paying journal |
| `app_meta` | when the shared demo was last reset |

### Rules the server enforces
- Sends lock both accounts (in id order) in one transaction, then check the balance, so racing sends can't overdraw. The same idempotency key returns the first result instead of sending again.
- Up to $5,000 a transfer and $10,000 in 24 hours; no paying yourself; you can only read your own history and requests.
- PayPal top-ups are added only after the server confirms the order with PayPal's sandbox (amount, US dollars, reference), once per order id.
- The shared demo is a sandbox: it can only pay and ask the sample people, nobody else can pay it, and it resets itself every 12 hours (or after 600 movements). Its admin view shows the sandbox only.
- Admins (emails in `ADMIN_EMAILS`) can flag any transfer or reverse a completed one; a reversal is a new journal, and the original is marked reversed.

### API
All amounts are whole cents. Signed-in routes need `Authorization: Bearer <token>`.

| Route | What it does |
|---|---|
| `POST /api/auth` | `{action:'signup', name, email, password, handle?}`, `{action:'signin', email, password}`, `{action:'demo'}`, `{action:'signout'}` |
| `GET /api/auth` | the signed-in user |
| `GET /api/wallet` | balance, savings, card, requests, contacts and the latest 50 lines in one answer |
| `POST /api/wallet` | `{action:'save' \| 'withdraw', amountCents}` savings moves; `{action:'reset-demo'}` |
| `GET /api/transactions` | `?q=&filter=all\|in\|out\|<category>&cursor=&limit=` searched on the server; `?id=` one receipt |
| `GET /api/transfers?to=` | find a person by @handle or email (handle and name only) |
| `POST /api/transfers` | `{to, amountCents, note?, idempotencyKey}` |
| `GET/POST /api/requests` | list; `{action:'create', from, amountCents, note?}`, `{action:'pay' \| 'decline' \| 'cancel', id}` |
| `GET /api/insights` | `?monthsBack=0..5&tz=<getTimezoneOffset()>` |
| `GET/PATCH/POST /api/card` | read, change switches and limit, `{action:'test-payment', channel}` |
| `POST /api/topup` | `{method:'card', amountCents}` or `{method:'paypal', amountCents, orderId, ref}` |
| `GET/POST /api/admin` | overview; `{action:'flag' \| 'unflag' \| 'reverse', id, reason?}` |
| `GET /api/paypal-config`, `POST /api/paypal-verify` | the PayPal sandbox switch and check (unchanged) |

### App screens
```
LockGate ── no PIN ──► Welcome: Try the demo account · Sign in / Create account · Use offline on this phone
   │                     └► PIN set-up (this device only)
   │──── locked ─────► Lock (biometrics → PIN)
   └──── unlocked ───► Tabs: Home · Activity · Insights · Card
                         + modals: Send, Request, Add money, Account · Receipt · Admin
```

## Run it
```bash
npm install
npx expo start          # Expo Go on Android or iPhone (biometrics work on a real device)
npx expo start --web    # web uses the PIN only
```
`expo start --web` has no `/api`, so the app runs in its phone-only mode there. To run the server too, use the Vercel CLI with a local Postgres:
```bash
createdb kestrel_wallet                        # or any Postgres you can reach
DATABASE_URL=postgres://localhost:5432/kestrel_wallet npx vercel dev
```
The tables, the sample people and the demo account are created on the first request.

| Variable | Where | What it does |
|---|---|---|
| `DATABASE_URL` | Vercel (server only, sensitive) | Postgres for the api functions. Unset: every route answers 503 and the app stays on the phone. |
| `ADMIN_EMAILS` | Vercel (optional) | Comma-separated emails that get the full admin view. |
| `TEST_DATABASE_URL` | local / CI | A throwaway database for the server tests. |

## Installable builds
- **Android APK**: `.github/workflows/android-apk.yml` builds one on every push to `main` (see the `latest-apk` release).
- EAS: `npx eas-cli@latest build -p android --profile preview`, or `-p ios` with an Apple Developer account.
- Web preview: `npm run build:web` (runs `npx expo export -p web`; a `vercel.json` is included, with the PayPal functions in `api/`).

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
The server tests (`tests/server-*.test.mjs`) run the real api functions against Postgres: sign-up, sign-in, the rate limit, sends, double taps, racing sends, the demo sandbox, history paging, requests, card rules, PayPal checks and the admin view, and that the whole ledger always adds up to zero. They need `TEST_DATABASE_URL` and are skipped without it:
```bash
TEST_DATABASE_URL=postgres://postgres:pg@localhost:5432/kestrel_wallet_test npm test
```
GitHub Actions runs all four on every push to main, with a Postgres service so the server tests run too (the CI badge above).

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).
