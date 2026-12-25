# App Review Notes (Apple) – One Question v2.3.0

This file has three parts: **A** is pasted into App Store Connect → App Review Information → Notes (limit 4000 bytes; use plain ASCII), **B** is for the owner only and is never pasted, **C** is reference for answering reviewer questions.

## A. Paste this text
Before pasting, check it against the final build: button names, and that every step works on a clean install.

```text
One Question asks the whole world one question a day. You answer first, then see how others answered.

NO ACCOUNT IS NEEDED FOR THE MAIN FEATURES.
1. Open the app and tap "See today's question".
2. Tap an answer. The 13+ confirmation, Terms and Privacy Policy links are shown before you answer. After a short Undo moment the answer is sent and the result opens. The guest's country comes from the IP address (country only, no location permission).
3. Below the result: countdown to the next question, an optional daily reminder (notification permission is asked only if you accept it) and the friend link.
To answer again on the same day: Profile > "Delete my guest data", then start again.

FRIEND LINK: after answering, tap "Have a friend guess", continue and copy the link. Open it in Safari, guess, then give your own answer. The page then shows the first person's answer. The app lists the guess under "Your links". The page is shown before sending: anyone with the link can guess and then see the answer. There is no free text or chat. Links close after 14 days or 20 guesses.

WIDGET: touch and hold the Home Screen > Edit > Add Widget > One Question. It shows today's question, the streak and whether you answered, never the answer itself.

SOUND: a short two-note sound plays once, only right after a new answer. It is silent in silent mode and can be turned off in Settings > Sound. The app does not use the microphone.

SIGN-IN (optional): for comments, likes, leaderboard names and question suggestions. Use Sign in with Apple with any Apple Account, or Google. Then choose a nickname and confirm 13+. Answers given as a guest move to the account.

ADS AND ATT: guests see no ads and no ATT prompt. To see the ATT prompt: sign in, finish the profile and stay on the main screen. The Google consent form (where required) comes first, then ATT. Banners are only on Archive, Leaderboard and Profile; rewarded ads are optional. The app works the same if tracking is denied.

LOCATION (optional): members can add their city, or choose a country from a list. Approximate location only, while in use. Coordinates are not stored.

USER CONTENT (1.2): only signed-in users can post comments. Comments are filtered before publishing, each has Report and Block, 3 reports hide it until reviewed, and moderators can ban users. Contact: sedomem@gmail.com (24-hour review target).

DELETION (5.1.1(v)): member: Profile > Settings > Delete my account. Guest: Profile > "Delete my guest data". Both delete immediately.

USAGE COUNTS: the app sends event names with no account, guest or device ID; the server keeps daily totals only. This is described in the Privacy Policy.

UPDATES: expo-updates delivers small JavaScript fixes only. It does not change the purpose of the app.

The question changes at 00:00 UTC. "Question sponsor" is a labeled link to the developer's own brand, not an ad network. No purchases.
```

## B. OWNER ONLY – do not paste
- **App Store Connect → Sign-In Information:** leave "Sign-in required" **off**. The main features work without login, and reviewers can use Sign in with Apple with their own account. Never put template words or passwords in the Notes field. If Apple asks for a demo account, type it only into the user name and password fields.
- **Google Play → App content → App access:** choose that **some functionality is restricted**, because comments, likes, leaderboard and suggestions need sign-in. Google asks for the full account details also for "Sign in with Google", reusable, valid from any location and without a 2-step code. Create a separate Google test account for this and type its details only in Play Console, never in this repository. Paste this instruction:

  `Main features need no login: open the app, tap "See today's question", tap an answer. For comments, likes, leaderboard and suggestions: Profile > Sign in > Continue with Google, use the account below, then choose any nickname and confirm 13+.`
- Before submitting: the Worker for 2.3 is live, Firebase Anonymous sign-in is enabled, today's question is a **choice** question (guests cannot answer written questions), and part A was walked through on a clean install of the store build.
- If the iOS build is made without the widget (`WIDGET_IOS=0`), delete the WIDGET paragraph.

## C. Reference
**Sign in with Apple (4.8):** offered next to Google; only name and email are requested; "Hide My Email" is supported. Apple token revocation runs on account deletion.

**Location (5.1.1, 5.1.5):** "While Using", approximate only. Purpose string (EN): "One Question uses your approximate location to attribute your answer to your country and city in the world statistics. Exact coordinates are never stored." (TR: "One Question, cevabını dünya istatistiklerinde ülkene ve şehrine yazmak için yaklaşık konumunu kullanır. Tam koordinatların asla saklanmaz.") Coordinates are rounded to 2 decimals, converted to country and city on the server and discarded. Without permission, the country comes from the IP address or, for members, from a list. A manually chosen country is excluded from country charts; an IP-derived one is included. No background location.

**User-generated content (1.2):** AI-assisted pre-moderation, report (spam/hate/sexual/harassment/other), block, admin review and ban, Terms, contact address. Guests cannot post text. The only user text on the friend page is the owner's nickname, which is moderated when it is chosen.

**Ads (5.1.2):** Google AdMob, only for members. UMP, then ATT. ATT purpose string (EN): "Allow One Question to use your data to show you more relevant ads that keep the app free. You can change this in Settings." (TR: "One Question'ın, uygulamayı ücretsiz tutan reklamları sana daha alakalı göstermek için verilerini kullanmasına izin ver. Bunu Ayarlar'dan değiştirebilirsin.") No interstitials; max ad content rating T.

**Notifications (4.5.4):** daily reminders at the user's hour and at 20:00, friend-guess notices (first 3 guesses of a link) and occasional announcements, all behind one switch in Settings. Not required for any feature.

**Age:** 13+; confirmed before the first guest answer and by a checkbox at profile setup. An optional birth year under 13 is rejected.

**Backend:** Cloudflare Worker, Firebase (Auth, Firestore EU), Expo (push, updates). Anthropic API moderates and translates comments; Anthropic or Google Gemini edits question suggestions for the admin.

Privacy: https://still-dawn-6f56.sedomem.workers.dev/legal/privacy · Terms: https://still-dawn-6f56.sedomem.workers.dev/legal/terms · Deletion: https://still-dawn-6f56.sedomem.workers.dev/legal/delete-account

## v2.3 form changes
- **Changes:** App Review Notes (replace with part A); "Sign-in required" off; App Privacy (see `apple-privacy-labels.md`); Play App access text and Data safety (see `play-data-safety.md`).
- **No change:** age rating result, category, export compliance (`ITSAppUsesNonExemptEncryption` = false), content rights, privacy policy URL, both purpose strings.
