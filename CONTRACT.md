# One Question v2 — Shared Contract (source of truth for all parts)

Product: one daily question to the whole world; see how each country/city/gender/age group answers.
Package/bundle id: `com.sedomem.onequestion` (Android + iOS). App name: "One Question" (TR store name "One Question – Günün Sorusu").
Languages: `tr`, `en`. Every UI string and question exists in both.
Firebase project: `one-question-8e3bc` (Firestore europe-west3, Spark plan). Web config:
```
apiKey AIzaSyAfC9O9Wt_6VZCel9P6CMUlOaKScXowMeU · authDomain one-question-8e3bc.firebaseapp.com
projectId one-question-8e3bc · storageBucket one-question-8e3bc.firebasestorage.app
messagingSenderId 4603457953 · appId 1:4603457953:web:d26c47589086ab78559be0
```
Backend: Cloudflare Worker at `https://still-dawn-6f56.sedomem.workers.dev` (name `still-dawn-6f56`). Base `API = https://still-dawn-6f56.sedomem.workers.dev`.

## Core rules
- **Clients never write Firestore.** All writes go through the Worker. Clients read Firestore directly only for public collections (questions, stats, leaderboards, config); `answers` are readable directly only by their author and admins (everyone else uses `GET /v1/answers`). Firestore rules = read-only for those, deny everything else.
- Auth: Firebase Auth. Google + Apple (iOS required) sign-in. Guest = not signed in (no anonymous auth). Worker verifies Firebase ID token (`Authorization: Bearer <idToken>`), RS256 against Google securetoken JWKs, `aud=one-question-8e3bc`, `iss=https://securetoken.google.com/one-question-8e3bc`.
- Guest: sees today's question + blurred top-3 teaser only. Every other screen shows a sign-in gate.
- Location required to answer: device sends coarse coords once per day (rounded to 2 decimals); Worker reverse-geocodes to `country` (ISO-2) + `city`, stores only those, never coordinates. If permission denied → user can browse but not answer. Worker cross-checks with `request.cf.country`; on mismatch keep geocoded value but set `locationMismatch=true` on user.
- One answer per user per question. Answer before seeing others (reveal after answering). This includes `leaderboards/*.topLiked` comments of today's question: the app hides them until the viewer has answered.
- Question day = UTC date. New question goes live 00:00 UTC (03:00 Türkiye). Question doc id = `YYYY-MM-DD`.
- Privacy thresholds: city stats shown only when city total ≥ 5; gender/age breakdowns only when bucket ≥ 5.
- Age gate: 13+. `birthYear` optional, but if given and age < 13 → reject. A required "13 yaşından büyüğüm / I am 13 or older" checkbox at profile setup.
- Age groups: `13-17, 18-24, 25-34, 35-44, 45-54, 55+`. Gender: `female, male, other, na` (na = prefer not to say).

## Firestore data model
```
users/{uid}            nickname, nicknameLower, lang, gender?, birthYear?, ageGroup?, country, city, locationUpdatedAt,
                       streak, bestStreak, lastAnswerDate (YYYY-MM-DD), freezes (int), suggestCredits (int),
                       totalAnswers, totalLikesReceived, createdAt, updatedAt, locationMismatch?, banned?
users/{uid}/blocks/{otherUid}   createdAt
admins/{uid}           email, createdAt                          (admin role; set manually or by Worker bootstrap)
questions/{YYYY-MM-DD} text{tr,en}, type 'choice'|'text', options[{id:'a'|'b'|'c'|'d', tr, en}] (choice only, 2-4),
                       allowComment bool, category, status 'draft'|'scheduled'|'live'|'archived',
                       sponsor?{name, url, logoUrl}, suggestionId?, createdAt, updatedAt, aiSummary?{tr,en},
                       quote?{tr, en (≤160), approved bool, type 'original'}  (Günün Sözü; public only when approved)
stats/{YYYY-MM-DD}     total, byOption{a:n..}, byCountry{TR:{total, a:n..}}, byCity{"TR|Ankara":{total, a:n..}},
                       byGender{female:{total,a..}}, byAge{"18-24":{total,a..}}, updatedAt
                       (dynamic map keys incremented with Firestore fieldTransforms increment; city key = `${CC}|${city}` with '.' and '/' stripped)
answers/{qid}_{uid}    questionId, uid, nickname, country, city, gender?, ageGroup?, optionId?, comment?, lang,
                       likes, status 'visible'|'pending'|'hidden', moderation?{flagged, reason}, createdAt
likes/{answerId}_{uid} answerId, uid, createdAt
reports/{autoId}       answerId, reporterUid, reason, createdAt, resolved
suggestions/{autoId}   uid, nickname, text, lang, status 'pending'|'approved'|'rejected'|'used', createdAt, questionId?
leaderboards/current   topAnswerers[{uid,nickname,country,count}], topStreaks[{uid,nickname,country,streak}],
                       topLiked[{answerId,questionId,nickname,country,comment,optionId,likes}],
                       topCountries[{country,count}], topCities[{key,country,city,count}], updatedAt   (top 20 each)
leaderboards/today     same shape but for today's question only
pushTokens/{uid}       token (Expo push token), platform, lang, tz (IANA), notifHour (default 10), updatedAt
notifications/{autoId} title{tr,en}, body{tr,en}, target 'all'|'tr'|'en', scheduledAt, sentAt?, sentCount, status
config/app             minVersion, latestVersion, adsEnabled, rewardedSuggest true, maintenance false
metrics/{YYYY-MM-DD}   dau, answers, newUsers, signups, countries, likes, suggestions  (written by Worker cron)
bans/{sha256(lower(email))}  createdAt   (written only when a banned user deletes the account; POST /v1/profile for a new user with that email → 403 BANNED)
```

## Worker HTTP API (JSON; CORS `*`; errors `{error:{code,message}}` with proper status)
Public (no auth):
- `GET /v1/today?lang=tr` → `{question, stats:{total, countries}, teaser:[{nickname,country,likes}]}` (teaser without comment text; cache 60s)
- `GET /v1/config` → config/app
- `GET /legal/privacy`, `/legal/terms`, `/legal/delete-account`, `/app-ads.txt` → static pages from `store/` (Worker serves them)
- `GET /` → admin panel HTML (admin/index.html bundled)
Auth (Firebase ID token):
- `POST /v1/profile` {nickname, lang, gender?, birthYear?, ageConfirmed:true} → user. Nickname 3-20 chars `[\p{L}\p{N}_.]`, unique (case-insensitive), AI-moderated.
- `GET  /v1/me` → user + `answeredToday` + `todayAnswer?`
- `POST /v1/location` {lat, lon} → {country, city}
- `POST /v1/answers` {questionId, optionId?, comment?(≤280)} → {answer, stats, rank?}. Validates: question live & id==today UTC, user has country, not banned, not already answered. Comment moderated by Claude Haiku (flag → status `pending`). Atomically: create answer, increment stats maps, update user streak (yesterday→+1; gap of 1 day & freezes>0 → consume freeze; else 1), totalAnswers.
- `GET  /v1/answers?questionId&sort=top|new&cursor&limit=20` → visible answers; top 3 by likes pinned (`pinned:true`) when sort=top; requires the caller to have answered that question if it is today's (else 403 `ANSWER_FIRST`). Excludes blocked users.
- `POST /v1/likes` {answerId} → toggles; {liked, likes}. Can't like own answer.
- `POST /v1/reports` {answerId, reason:'spam'|'hate'|'sexual'|'harassment'|'other'} ; 3 reports → status `pending`.
- `POST /v1/blocks` {uid} / `DELETE /v1/blocks/:uid`
- `POST /v1/translate` {answerId, target:'tr'|'en'} → {text} (Claude Haiku, cached in KV `tr:{answerId}:{target}`)
- `POST /v1/suggestions` {text(10-200)} → consumes 1 `suggestCredits` (403 `NO_CREDIT` if 0)
- `POST /v1/push/register` {token, platform, lang, tz, notifHour?} ; `DELETE /v1/push/register` (notifications off)
- `DELETE /v1/account` → deletes user doc, blocks, answers (and decrements stats), likes by user, suggestions, pushTokens, then Firebase Auth user (Identity Toolkit `accounts:delete` with service account). Required by both stores. Optional JSON body `{ appleAuthorizationCode?: string (≤2000) }` — iOS Apple users re-authorize at delete time; the Worker exchanges the code and revokes the Apple token (`appleid.apple.com/auth/token` + `/auth/revoke`, guideline 5.1.1(v)), best-effort, never blocks deletion.
- `GET /v1/admob/ssv?...` AdMob server-side verification callback (public, signature-verified with Google's AdMob verifier keys `https://www.gstatic.com/admob/reward/verifier-keys.json`, ECDSA P-256/SHA-256). `custom_data` = `suggest` | `freeze`; `user_id` = uid. Credits +1 `suggestCredits` or `freezes` (max 3). Idempotent on `transaction_id` (KV).
Admin (ID token + `admins/{uid}` exists):
- `POST /admin/bootstrap` (auth only; first admin, email must equal `ADMIN_EMAIL`)
- `GET/POST/PUT/DELETE /admin/questions[/:id]` (list next 60 days + past 30)
- `POST /admin/questions/import` {questions:[{date|id, text, type, options?, allowComment?, category?, status?(default draft), sponsor?}], overwrite?:false} → {created[], updated[], skipped[]}. Max 400. All-or-nothing validation: any invalid item → 400 `INVALID_IMPORT` with `error.details[{index,id?,code,message}]`, nothing written. Existing dates skipped unless overwrite:true.
- `POST /admin/ai/generate` {category?, count} → draft questions TR+EN with options and a matching quote{tr,en, approved:true} (same AI call; admin can untick)
- `POST /admin/ai/quote` {text{tr,en?}, previous?} → {quote{tr,en,approved:true}} — regenerate only the quote (on demand)
- `POST /admin/ai/translate` {text, from, to}
- `POST /admin/ai/summary/:questionId` → writes `aiSummary` per country-free overview
- `GET /admin/moderation` (pending answers + open reports) ; `POST /admin/moderation/:answerId` {action:'approve'|'hide'|'ban'}
- `GET /admin/suggestions` ; `POST /admin/suggestions/:id` {action:'approve'|'reject'|'schedule', date?}
- `GET /admin/metrics?days=30` ; `GET /admin/users?q=` ; `POST /admin/users/:uid` {action:'ban'|'unban'}
- `POST /admin/notifications` {title{tr,en}, body{tr,en}, target, scheduledAt?} ; `GET /admin/notifications`
- `GET /admin/config` ; `PUT /admin/config` (only provided keys are updated)
Cron (wrangler `crons`): `*/15 * * * *` → (a) at 00:00-00:14 UTC: set yesterday `archived`, today `live`; if today missing, promote next `scheduled` or alert in metrics; (b) send due scheduled notifications; (c) daily-question push to users whose local time hour == notifHour and haven't answered (Expo push API, batches of 100). `0 * * * *` → rebuild leaderboards. `5 0 * * *` → write metrics for yesterday + AI summary of yesterday.
Secrets: `FIREBASE_SA_JSON` (service account JSON), `ANTHROPIC_API_KEY`, `EXPO_ACCESS_TOKEN` (optional), `APPLE_KEY_ID` + `APPLE_PRIVATE_KEY` (optional, Sign in with Apple revocation; vars `APPLE_TEAM_ID`, `APPLE_CLIENT_ID`). KV binding `OQ_KV`. Firestore via REST (`firestore.googleapis.com/v1/projects/one-question-8e3bc/databases/(default)/documents`, OAuth2 JWT from service account, scope datastore + identitytoolkit, token cached in KV). Reverse geocode: `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=..&longitude=..&localityLanguage=en` (fallback `request.cf.country`, city from `request.cf.city`).
Models: moderation/translation `claude-haiku-5-5`, generation `claude-sonnet-5-5` (verify names via Anthropic docs).

## Ads (AdMob)
- Rewarded: "Soru öner" (credit) and "Seri dondurma" (freeze). SSV callback URL = `${API}/v1/admob/ssv`.
- Banner: Archive, Leaderboard, Profile bottoms only. **Never** on Today/answer/reveal. No interstitials.
- Consent: Google UMP before any ad request; iOS ATT prompt after UMP. Use test ad unit IDs in dev; real IDs from `app.config` extra (placeholders `ADMOB_*`).

## Design tokens (brand)
Dark-first, also light. Font: Inter (fallback system). Radius 16 cards / 12 controls / 999 pills. Spacing 4-pt scale.
```
bg #0B1420  surface #132233  surface2 #1B2E44  border rgba(255,255,255,0.08)
text #F2F6FA  text2 #A9B8C8  text3 #6E8094
primary #3CAFF6 (brand blue)  primaryDeep #1478D4  accent #FFB547 (streak/flame)  success #2FD27A  danger #FF5A5F
light mode: bg #F5F8FB surface #FFFFFF surface2 #EDF2F7 text #0B1420 text2 #4A5B6E text3 #7C8DA0
option colors (charts): a #3CAFF6  b #FF8A5B  c #9B7BFF  d #2FD27A
```
Logo: globe with a single question mark (existing icon motif, blue gradient #3CAFF6→#1478D4).

## Repo layout (GitHub repo `one-question`)
```
mobile/   Expo app (Expo Router, TypeScript)
worker/   Cloudflare Worker (TypeScript, wrangler) — serves API, admin, legal pages
admin/    admin/index.html (single file; bundled into worker as text)
store/    brand assets, store listings TR/EN, legal pages (privacy, terms, delete-account), app-ads.txt, data-safety answers
infra/    firestore.rules, keystore (NOT committed), checklist
```
