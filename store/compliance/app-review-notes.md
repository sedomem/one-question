# App Review Notes (Apple) – One Question v2.1.0

**Summary:** One Question shows one question per day to users worldwide. Users answer first, then see how other countries, cities, genders and age groups answered.

**Demo access (no account needed for first look):** Launch the app → Today screen shows today's question and a blurred top-3 teaser as a guest (no sign-in). The guest can tap an answer option: the choice is stored only on the device (not sent anywhere) and the sign-in screen opens ("Sign in to save your answer"); after sign-in it is pre-selected and the user confirms. Guests can keep browsing the question without an account (5.1.1). Tapping any other tab shows a sign-in gate.
**Demo account:** Sign in with Apple or Google works with any account. Reviewer test account (fill before submission): email `REVIEWER_EMAIL`, password `REVIEWER_PASSWORD` (Google test account). Nothing else is required; the profile setup asks nickname and the "I am 13 or older" checkbox.

**Sign in with Apple (4.8):** Offered next to Google sign-in on the sign-in gate; only name/email requested; "Hide My Email" is supported.

**Location (5.1.1, 2.5.x):** "While Using" permission only, requested when the user taps Answer. Purpose string (EN): "One Question uses your approximate location to attribute your answer to your country and city in the world statistics. Exact coordinates are never stored." (TR: "One Question, cevabını dünya istatistiklerinde ülkene ve şehrine yazmak için yaklaşık konumunu kullanır. Tam koordinatların asla saklanmaz.") Coordinates are rounded to 2 decimals, converted server-side to country and city, and discarded. If denied or unavailable, the user can instead pick their country from a searchable list (no permission needed) and still answer; manually chosen countries are excluded from country charts only. Granting location later switches to GPS automatically. Location is not used in the background.

**User-generated content (1.2):** Comments are optional. Safeguards: (1) AI-assisted pre-moderation of every comment (flagged comments are held), (2) in-app Report on every comment (spam/hate/sexual/harassment/other; 3 reports auto-hide pending review), (3) Block user (hides their content), (4) admin moderation panel with ban, (5) Terms prohibit objectionable content, (6) contact sedomem@gmail.com with 24h review target. Users are identified only by nickname + country/city.

**Account deletion (5.1.1(v)):** Profile → Settings → Delete my account (confirmation, then immediate deletion of profile, answers, comments, likes and the Firebase Auth account). Web page: https://still-dawn-6f56.sedomem.workers.dev/legal/delete-account

**Ads (5.1.2):** Google AdMob. Google UMP consent form at first launch, then ATT prompt (iOS 14.5+). ATT purpose string (EN): "Allow One Question to use your data to show you more relevant ads that keep the app free. You can change this in Settings." (TR: "One Question'ın, uygulamayı ücretsiz tutan reklamları sana daha alakalı göstermek için verilerini kullanmasına izin ver. Bunu Ayarlar'dan değiştirebilirsin.") Banners appear only on Archive (including a past question's results), Leaderboard and Profile; optional rewarded ads give a question-suggestion credit or streak freeze. No ads on Today's question, answer or results screens; no interstitials. Max ad content rating: T (teen). App works if ATT is denied (non-personalized ads).

**Notifications:** Optional daily reminders at 10:00 and, only if the user has not opened the app that day, at 20:00 (local time); both are covered by the single notification switch in Settings. The permission is requested once, right after first sign-in (the sign-in gate appears when a guest first taps an answer). Order of system prompts on first sign-in: notifications, then Google UMP consent, then the iOS ATT prompt.

**Question sponsor label (v2.1):** Some questions show an editorial, clearly labeled "Question sponsor" badge (logo + external link; sponsor is the developer's own brand, Kortbul Raket Sporları). It is not an AdMob ad and does not collect or track anything. There are still no AdMob ads on the Today question.

**Rate the app (v2.1):** Settings → "Rate the app" opens the App Store write-review page on user tap only (no automatic review prompts).

**Age:** 13+; age confirmation checkbox at profile setup, optional birth year rejected if under 13.

**Backend:** Cloudflare Worker + Firebase (Auth, Firestore EU). Anthropic API used for text moderation/translation. No purchases, no external payments.

**Notes for review:** Question changes daily at 00:00 UTC. If today's question was already answered by the demo account, use "Archive" to view past questions. Privacy: https://still-dawn-6f56.sedomem.workers.dev/legal/privacy · Terms: .../legal/terms

## v2.1 form changes
- App Store Connect: **none** (no new data types). Optionally update the review notes with the text above (already in this file).
