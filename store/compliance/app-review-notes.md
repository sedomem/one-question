# App Review Notes (Apple) – One Question v2.0.0

**Summary:** One Question shows one question per day to users worldwide. Users answer first, then see how other countries, cities, genders and age groups answered.

**Demo access (no account needed for first look):** Launch the app → Today screen shows today's question and a blurred top-3 teaser as a guest (no sign-in). Tapping any other tab or "Answer" shows a sign-in gate.
**Demo account:** Sign in with Apple or Google works with any account. Reviewer test account (fill before submission): email `REVIEWER_EMAIL`, password `REVIEWER_PASSWORD` (Google test account). Nothing else is required; the profile setup asks nickname and the "I am 13 or older" checkbox.

**Sign in with Apple (4.8):** Offered next to Google sign-in on the sign-in gate; only name/email requested; "Hide My Email" is supported.

**Location (5.1.1, 2.5.x):** "While Using" permission only, requested when the user taps Answer. Purpose string: "One Question uses your approximate location once a day to attribute your answer to your country and city for the world statistics. Exact coordinates are never stored." Coordinates are rounded to 2 decimals, converted server-side to country and city, and discarded. If denied the user can browse but cannot answer. Location is not used in the background.

**User-generated content (1.2):** Comments are optional. Safeguards: (1) AI-assisted pre-moderation of every comment (flagged comments are held), (2) in-app Report on every comment (spam/hate/sexual/harassment/other; 3 reports auto-hide pending review), (3) Block user (hides their content), (4) admin moderation panel with ban, (5) Terms prohibit objectionable content, (6) contact sedomem@gmail.com with 24h review target. Users are identified only by nickname + country/city.

**Account deletion (5.1.1(v)):** Profile → Settings → Delete my account (confirmation, then immediate deletion of profile, answers, comments, likes and the Firebase Auth account). Web page: https://still-dawn-6f56.sedomem.workers.dev/legal/delete-account

**Ads (5.1.2):** Google AdMob. Google UMP consent form at first launch, then ATT prompt (iOS 14.5+). Banners appear only on Archive, Leaderboard and Profile; optional rewarded ads give a question-suggestion credit or streak freeze. No ads on the question/answer/results screens; no interstitials. App works if ATT is denied (non-personalized ads).

**Notifications:** Optional daily reminder (permission requested after first answer).

**Age:** 13+; age confirmation checkbox at profile setup, optional birth year rejected if under 13.

**Backend:** Cloudflare Worker + Firebase (Auth, Firestore EU). Anthropic API used for text moderation/translation. No purchases, no external payments.

**Notes for review:** Question changes daily at 00:00 UTC. If today's question was already answered by the demo account, use "Archive" to view past questions. Privacy: https://still-dawn-6f56.sedomem.workers.dev/legal/privacy · Terms: .../legal/terms
