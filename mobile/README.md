# One Question v2: mobile

Expo SDK 58 · Expo Router · TypeScript. The contract is in `../CONTRACT.md`. The app never writes to Firestore. All writes go through the Worker API.

## Run
```bash
npm install
cp .env.example .env          # optional in dev; Google test ad IDs are the defaults
npx expo run:android          # or run:ios. This app needs a development build (native modules); Expo Go won't work
npx expo start --dev-client
npm run typecheck
```

## Env vars (read in `app.config.ts`)
| Var | Where to get it |
|---|---|
| `API_URL` | Worker base URL (default `https://still-dawn-6f56.sedomem.workers.dev`) |
| `EAS_PROJECT_ID` | `npx eas-cli init`. Expo push tokens need it |
| `GOOGLE_WEB_CLIENT_ID` | Firebase console → Auth → Google → Web client ID |
| `GOOGLE_IOS_CLIENT_ID` | Google Cloud iOS OAuth client (bundle `com.sedomem.onequestion`); the URL scheme is derived from it |
| `ADMOB_ANDROID_APP_ID`, `ADMOB_IOS_APP_ID` | AdMob app IDs |
| `ADMOB_REWARDED_SUGGEST_*`, `ADMOB_REWARDED_FREEZE_*`, `ADMOB_BANNER_*` | AdMob ad unit IDs (`_ANDROID` / `_IOS`) |
| `IOS_APP_STORE_ID` | Numeric App Store ID (for the force-update button) |

For EAS builds, set these as EAS environment variables: `npx eas-cli env:create`.
In `__DEV__`, ads always use Google test units.
Set the rewarded SSV callback in AdMob to `${API_URL}/v1/admob/ssv`.
Android Google Sign-In also needs the SHA-1 of the upload key and the Play app-signing key registered in Firebase (see `../infra/fingerprints.txt`).

## EAS
```bash
npx eas-cli build --profile development --platform android
npx eas-cli build --profile preview --platform android      # internal APK
npx eas-cli build --profile production --platform all       # AAB / IPA, versionCode/buildNumber auto-increment
npx eas-cli submit --profile production --platform android  # needs ./secrets/play-service-account.json
```
Before you submit to iOS, fill in the placeholders in `eas.json`: `submit.production.ios`.

## Notes
- Brand assets are referenced from `../store/brand/`. Local `assets/images` files are used only as fallbacks.
- Archive query: `questions where status=='archived' orderBy __name__ desc`. If Firestore asks for a composite index (status ASC, __name__ DESC), create it. Until then the app falls back to sorting on the client.
- Layout: `src/app` holds the routes. Alongside it are `src/components`, `src/hooks` (data loaders), `src/services` (ads, push, location, rewards), `src/i18n` (tr/en), `src/theme` (tokens) and `src/auth`.
