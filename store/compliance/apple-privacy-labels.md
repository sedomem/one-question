# App Store Connect – App Privacy (nutrition label) answers

**Do you or your third-party partners collect data from this app?** Yes
**Tracking:** **Yes** – personalized ads via Google AdMob use the advertising identifier (IDFA, only after ATT consent) to track across apps/sites owned by other companies. If the user declines ATT / UMP, no tracking occurs. (ATT prompt text, NSUserTrackingUsageDescription — EN: "Allow One Question to use your data to show you more relevant ads that keep the app free. You can change this in Settings." / TR: "One Question'ın, uygulamayı ücretsiz tutan reklamları sana daha alakalı göstermek için verilerini kullanmasına izin ver. Bunu Ayarlar'dan değiştirebilirsin.")
Privacy policy URL: https://still-dawn-6f56.sedomem.workers.dev/legal/privacy
Tracking domains: let Xcode privacy report decide (AdMob SDK manifest includes its domains).

| Data type | Collected | Linked to user | Used for tracking | Purposes |
|---|---|---|---|---|
| Contact Info – Email Address | Yes | Yes | No | App Functionality |
| Contact Info – Name | Yes | Yes | No | App Functionality |
| Identifiers – User ID | Yes | Yes | No | App Functionality |
| Identifiers – Device ID (IDFA) | Yes (AdMob) | Yes (via ad SDK) | **Yes** | Third-Party Advertising |
| Location – Coarse Location | Yes | Yes (country/city stored on profile) | No | App Functionality, Analytics |
| User Content – Other User Content (answers, comments, suggestions) | Yes | Yes | No | App Functionality |
| Sensitive Info | No (gender is optional – if Apple's form lists "Gender" select it under Other Data → no; see note) | – | – | – |
| Other Data – optional gender, birth year, push token, likes/reports/blocks | Yes | Yes | No | App Functionality, Analytics (aggregate) |
| Usage Data – Product Interaction (AdMob) | Yes | No/Yes (per SDK) | Yes if ATT allowed | Third-Party Advertising, Analytics |
| Usage Data – Advertising Data (AdMob) | Yes | Yes | Yes if ATT allowed | Third-Party Advertising |
| Diagnostics – Crash/Performance (AdMob SDK) | Yes | No | No | App Functionality, Analytics |
| Purchases, Financial, Health, Contacts, Photos, Audio, Browsing/Search history | No | – | – | – |

Notes:
- Precise location: **No** (coordinates rounded to ~1 km and not stored).
- Declare "Gender"/"birth year" under Other Data (App Functionality, linked, not tracking).
- Info.plist: NSLocationWhenInUseUsageDescription, NSUserTrackingUsageDescription (localized EN/TR via `mobile/locales/*.json`), SKAdNetworkItems (Google list), GADApplicationIdentifier.
- Location purpose string — EN: "One Question uses your approximate location to attribute your answer to your country and city in the world statistics. Exact coordinates are never stored." / TR: "One Question, cevabını dünya istatistiklerinde ülkene ve şehrine yazmak için yaklaşık konumunu kullanır. Tam koordinatların asla saklanmaz."
- PrivacyInfo.xcprivacy (`ios.privacyManifests` in app.config.ts) declares the same data types, linked/tracking flags and purposes as the table above.
- Sign in with Apple is offered alongside Google (guideline 4.8). Account deletion in-app (5.1.1(v)).

## v2.1 form changes
App Store Connect → App Privacy: **no change required.** Coarse Location (linked, App Functionality, Analytics) already covers both GPS-derived and user-selected country. The guest's pending answer choice stays on the device only (not collected). Location permission remains While Using; the purpose string is unchanged. Update the privacy policy text so location is described as optional (manual country alternative).
