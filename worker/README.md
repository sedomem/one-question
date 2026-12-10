# One Question — Worker (`still-dawn-6f56`)

API, admin panel (`/` ← `../admin/index.html`), legal pages and `app-ads.txt` are all served by this Worker. Spec: `../CONTRACT.md`.

## Setup
```bash
npm install
npx wrangler login
npx wrangler kv namespace create OQ_KV      # copy the id into wrangler.jsonc (replace REPLACE_WITH_KV_ID)
```

**Firebase service account:** Firebase Console → Project settings → Service accounts → *Generate new private key*.
The account needs **Cloud Datastore User** and **Firebase Authentication Admin** roles (the default `firebase-adminsdk` account already has both).
```bash
npx wrangler secret put FIREBASE_SA_JSON < one-question-sa.json   # paste the whole JSON
npx wrangler secret put ANTHROPIC_API_KEY                          # optional (AI moderation, comment translation, admin AI)
npx wrangler secret put GEMINI_API_KEY                             # optional (free-tier fallback for ADMIN AI only)
npx wrangler secret put EXPO_ACCESS_TOKEN                          # optional (only if Expo push security is enabled)
npx wrangler secret put APPLE_KEY_ID                               # optional (Sign in with Apple key ID, 10 chars)
npx wrangler secret put APPLE_PRIVATE_KEY < AuthKey_XXXXXXXXXX.p8  # optional (the .p8 PEM for that key)
```
Vars live in `wrangler.jsonc` (`API_ORIGIN`, `ADMIN_EMAIL`, `FIREBASE_PROJECT_ID`, `MODEL_FAST`, `MODEL_SMART`, `GEMINI_MODEL`, `APPLE_TEAM_ID`, `APPLE_CLIENT_ID`).

**Sign in with Apple revocation (App Store 5.1.1(v)):** Apple Developer → Certificates, Identifiers & Profiles → Keys →
new key with *Sign in with Apple* enabled (primary App ID `com.sedomem.onequestion`) → download the `.p8` once. With
`APPLE_KEY_ID` + `APPLE_PRIVATE_KEY` set, `DELETE /v1/account` exchanges the client's `appleAuthorizationCode` and revokes
the Apple token. Without them the revoke is skipped (logged); deletion always proceeds.

**AI & moderation (both keys optional):**
- User text (answer comments, nicknames, suggestions) always goes through the free local filter `src/lib/badwords.ts` first
  (TR/EN profanity, slurs, sexual/hate terms, links, emails, @handles, phone numbers). Flagged → comment `pending`,
  nickname `NICKNAME_REJECTED`, suggestion stored with `moderation.flagged`. Not flagged → Claude moderation if
  `ANTHROPIC_API_KEY` is set, otherwise accepted. User text is **never** sent to Gemini.
- Comment translation (`POST /v1/translate`) needs `ANTHROPIC_API_KEY`; without it → `503 AI_DISABLED`.
- Admin AI (question generation, question translation, daily stats summary): Anthropic if `ANTHROPIC_API_KEY` is set,
  else Gemini if `GEMINI_API_KEY` is set (model `GEMINI_MODEL`, default `gemini-3.8-flash`, free tier available —
  key from https://aistudio.google.com/apikey), else `503 AI_DISABLED`. The summary only uses aggregated stats.

**Firestore indexes:** deploy `../infra/firestore.indexes.json` (`firebase deploy --only firestore:indexes` from `infra/`). Missing indexes return `FIRESTORE_ERROR` with a link in the Worker logs.

**AdMob SSV:** AdMob → Apps → app → Ad units → each rewarded unit → *Server-side verification* → callback URL
`https://still-dawn-6f56.sedomem.workers.dev/v1/admob/ssv`. The app must set `userId = Firebase uid` and `customData = "suggest" | "freeze"`.

## Deploy
```bash
npm test && npm run typecheck
npm run deploy                  # = wrangler deploy (creates placeholders for missing static files first, never overwrites)
```
Dry run: `npx wrangler deploy --dry-run --outdir /tmp/oq-worker-dist`.

**First admin:** sign in to the panel at `/` with `ADMIN_EMAIL` and press *bootstrap* (`POST /admin/bootstrap`). It works only while `admins` is empty, so do it right after the first deploy.

## Crons (UTC)
- `*/15 * * * *`: question rollover (idempotent; promotes the next `scheduled` question if today is missing, otherwise writes `metrics/{today}.alert`), due notifications, and the daily push at local `notifHour`.
- `0 * * * *`: `leaderboards/current` + `leaderboards/today`.
- `5 0 * * *`: `metrics/{yesterday}` + AI summary.
