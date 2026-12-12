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
| Location – Approximate location (country/city; coords processed transiently, not stored; or country chosen by the user) | Yes | **Yes** (rounded coordinates sent to BigDataCloud for reverse geocoding; not sent when the user picks a country manually) | Optional (GPS or manual country; one is needed to answer) | App functionality, Analytics | No |
| Location – Precise location | **No** | No | – | – | – |
| Messages / App activity – Other user-generated content (answers, comments, suggestions) | Yes | **Yes** (comment text to Anthropic for moderation/translation; shown to other users) | Optional (comment), Required (answer) | App functionality, Fraud prevention/security | No |
| App activity – App interactions (likes, reports, blocks, streaks; ad interactions via AdMob SDK) | Yes | **Yes** (Google AdMob) | Optional | App functionality, Fraud prevention/security, Advertising or marketing, Analytics | No |
| App info and performance – Crash logs | Yes (AdMob SDK) | **Yes** (Google AdMob) | Required for ads | Advertising or marketing, Analytics | No |
| App info and performance – Diagnostics (performance) | Yes (AdMob SDK) | **Yes** (Google AdMob) | Required for ads | Advertising or marketing, Analytics | No |
| Device or other IDs – Advertising ID | Yes (AdMob) | **Yes** (Google AdMob) | Optional (depends on consent) | Advertising or marketing, Fraud prevention | No |
| Device or other IDs – Push token | Yes | **Yes** (Expo push service, Google FCM) | Optional | App functionality (notifications) | No |
| Device or other IDs – IP address / device info (via AdMob SDK) | Yes | Yes (AdMob) | Required for ads | Advertising, Analytics | Yes for server logs |
| Financial info, Health and fitness, Contacts, Photos/videos, Audio, Files, Calendar, Web browsing, Search history | **No** | – | – | – | – |

Notes for the form:
- Data processed by service providers on our behalf (Firebase, Cloudflare) is **not** "shared" under Play rules. Anthropic, Expo and BigDataCloud act as processors; if conservative, declare them as shared (as above).
- Mark "Data is processed ephemerally" only for coordinates (not a separate type; mention in policy).
- Data collected by the AdMob SDK follows Google's disclosures: Advertising ID, App interactions, Crash logs and Diagnostics are declared above as collected + shared for Advertising/Analytics (matches Apple labels: Product Interaction, Crash Data, Performance Data).
- Families policy: **not** a Families app; target audience 13+ (declare 13-15, 16-17, 18+; not under 13).

## v2.1 form changes
Play Console → App content → Data safety:
1. **Location → Approximate location:** change "Required or optional" from *Required* to **Optional** (users can choose a country manually instead of granting location). Collected: Yes; Shared: unchanged. Purposes unchanged (App functionality, Analytics).
2. No new data types: the user-selected country is stored as the same country field; the guest's pending answer choice is kept only in on-device storage and is not transmitted until the signed-in user submits (not "collected").
3. Re-check the privacy policy wording: location is optional; a manually chosen country is excluded from country charts only.
