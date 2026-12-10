# Ads declaration

**Google Play – App content → Ads:** "Yes, my app contains ads."
**Ad network:** Google AdMob only (no mediation, no other SDKs).
**Formats:** Banner (Archive, Leaderboard, Profile bottoms) and Rewarded video (opt-in: "Soru öner" suggestion credit, "Seri dondurma" streak freeze, verified via AdMob SSV callback `https://still-dawn-6f56.sedomem.workers.dev/v1/admob/ssv`). **No interstitials, no app-open ads.**
**Placement rules:** Never on Today / answer / reveal screens (past-question results opened from Archive show a bottom banner); banners never overlap interactive controls; rewarded ads always user-initiated and clearly labeled with the reward.
**Audience:** 13+; not directed to children; the app sets only `maxAdContentRating = T` in code (`setRequestConfiguration` before SDK init). `tagForChildDirectedTreatment` and `tagForUnderAgeOfConsent` are **not** set (app is 13+, not child-directed).
**Consent:** Google UMP (CMP) before any ad request (EEA/UK/CH and others as configured); iOS ATT after UMP. Non-personalized ads served if consent/ATT declined.
**Advertising ID:** Declared in Play Console (Advertising ID usage: **Advertising**), `com.google.android.gms.permission.AD_ID` in manifest. iOS: ATT, `NSUserTrackingUsageDescription`, SKAdNetwork IDs.
**app-ads.txt:** hosted at https://still-dawn-6f56.sedomem.workers.dev/app-ads.txt; for AdMob verification put it at the root of the developer website domain listed in the store listing (e.g. a custom domain) and replace `pub-XXXXXXXXXXXXXXXX`.
**Ad content filters (AdMob console):** block Gambling, Dating, Sexual, Alcohol, Politics/Religion categories; Max ad content rating T.
**Disclosure:** Privacy policy §9 and Terms §6 describe ads; Data safety/Privacy labels declare advertising ID.
**Placeholders to fill:** AdMob App IDs (Android/iOS), ad unit IDs (`ADMOB_*` in app.config extra), publisher ID in app-ads.txt.
