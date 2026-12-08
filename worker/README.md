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
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put EXPO_ACCESS_TOKEN                          # optional (only if Expo push security is enabled)
```
Vars live in `wrangler.jsonc` (`API_ORIGIN`, `ADMIN_EMAIL`, `FIREBASE_PROJECT_ID`, `MODEL_FAST`, `MODEL_SMART`).

**Firestore indexes:** deploy `firestore.indexes.json` (copy into `infra/` or run `firebase deploy --only firestore:indexes`). Missing indexes return `FIRESTORE_ERROR` with a link in the Worker logs.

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
