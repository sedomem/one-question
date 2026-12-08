# Google Play – Data safety form answers (One Question v2.0.0)

## Section 1 – Data collection and security
- Does your app collect or share any of the required user data types? **Yes**
- Is all of the user data collected by your app encrypted in transit? **Yes** (HTTPS/TLS)
- Which account creation methods does your app support? **OAuth** (Google, Apple)
- Do you provide a way for users to request that their data be deleted? **Yes**
  - Delete account URL: https://still-dawn-6f56.sedomem.workers.dev/legal/delete-account
  - In-app: Profile → Settings → Delete my account; email: sedomem@gmail.com (30 days)
  - Users can request deletion of some data without deleting the account? **No** (only full account deletion)
- Privacy policy URL: https://still-dawn-6f56.sedomem.workers.dev/legal/privacy

## Section 2 – Data types (Collected = C, Shared = S; "shared" = transferred to a third party, excluding service providers acting on our behalf and user-initiated public posts)

| Category / type | Collected | Shared | Required/Optional | Purposes | Ephemeral |
|---|---|---|---|---|---|
| Personal info – Name | Yes (from Google/Apple sign-in, held in auth account, not displayed) | No | Required | Account management | No |
| Personal info – Email address | Yes | No | Required | Account management | No |
| Personal info – User IDs (nickname, account ID) | Yes | No | Required | App functionality, Account management | No |
| Personal info – Gender (under "Other info"/"Personal info – Gender identity" if offered) | Yes | No | Optional | Analytics (aggregate statistics), App functionality | No |
| Personal info – Birth year (under "Other info"; derived age group) | Yes | No | Optional | App functionality (aggregate stats) | No |
| Location – Approximate location (country/city; coords processed transiently, not stored) | Yes | **Yes** (rounded coordinates sent to BigDataCloud for reverse geocoding) | Required to answer | App functionality, Analytics | No |
| Location – Precise location | **No** | No | – | – | – |
| Messages / App activity – Other user-generated content (answers, comments, suggestions) | Yes | **Yes** (comment text to Anthropic for moderation/translation; shown to other users) | Optional (comment), Required (answer) | App functionality, Fraud prevention/security | No |
| App activity – App interactions (likes, reports, blocks, streaks) | Yes | No | Optional | App functionality, Fraud prevention/security | No |
| App info and performance – Crash logs / Diagnostics | Only if the Firebase/Expo build includes them; **No** by default (declare Yes if Sentry/Crashlytics is added) | – | – | – | – |
| Device or other IDs – Advertising ID | Yes (AdMob) | **Yes** (Google AdMob) | Optional (depends on consent) | Advertising or marketing, Fraud prevention | No |
| Device or other IDs – Push token | Yes | **Yes** (Expo push service, Google FCM) | Optional | App functionality (notifications) | No |
| Device or other IDs – IP address / device info (via AdMob SDK) | Yes | Yes (AdMob) | Required for ads | Advertising, Analytics | Yes for server logs |
| Financial info, Health and fitness, Contacts, Photos/videos, Audio, Files, Calendar, Web browsing, Search history | **No** | – | – | – | – |

Notes for the form:
- Data processed by service providers on our behalf (Firebase, Cloudflare) is **not** "shared" under Play rules. Anthropic, Expo and BigDataCloud act as processors; if conservative, declare them as shared (as above).
- Mark "Data is processed ephemerally" only for coordinates (not a separate type; mention in policy).
- Declare that data collected by AdMob follows Google's disclosures (Advertising ID, App interactions, Diagnostics collected by the SDK: **Diagnostics – Crash logs / Performance** and **App interactions** = collected+shared for Advertising/Analytics). Add these two rows if the Play Console SDK check flags them.
- Families policy: **not** a Families app; target audience 13+ (declare 13-15, 16-17, 18+; not under 13).
