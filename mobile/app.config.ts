/// <reference types="node" />
import type { ConfigContext, ExpoConfig } from 'expo/config';
import fs from 'node:fs';
import path from 'node:path';

const env = process.env;

// Brand assets live in ../store/brand; fall back to local placeholders if missing.
function brand(file: string, fallback: string): string {
  const p = path.join(__dirname, '..', 'store', 'brand', file);
  return fs.existsSync(p) ? `../store/brand/${file}` : fallback;
}

// Google test IDs are the defaults so dev/preview builds never serve real ads by accident.
const TEST = {
  androidAppId: 'ca-app-pub-3940256099942544~3347511713',
  iosAppId: 'ca-app-pub-3940256099942544~1458002511',
  rewardedAndroid: 'ca-app-pub-3940256099942544/5224354917',
  rewardedIos: 'ca-app-pub-3940256099942544/1712485313',
  bannerAndroid: 'ca-app-pub-3940256099942544/9214589741',
  bannerIos: 'ca-app-pub-3940256099942544/2435281174',
};

// Default (English) permission strings; Turkish lives in ./locales/tr.json (iOS InfoPlist.strings).
const EN_IOS: Record<string, string> = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'locales', 'en.json'), 'utf8'),
).ios;
const LOCATION_TEXT = EN_IOS.NSLocationWhenInUseUsageDescription;
const TRACKING_TEXT = EN_IOS.NSUserTrackingUsageDescription;

// Google's SKAdNetwork list (developers.google.com/admob/ios/3p-skadnetworks, updated 2026-01-30).
const SKADNETWORK_ITEMS = [
  'cstr6suwn9', '4fzdc2evr5', '2fnua5tdw4', 'ydx93a7ass', 'p78axxw29g', 'v72qych5uu', 'ludvb6z3bs', 'cp8zw746q7',
  '3sh42y64q3', 'c6k4g5qg8m', 's39g8k73mm', 'wg4vff78zm', '3qy4746246', 'f38h382jlk', 'hs6bdukanm', 'mlmmfzh3r3',
  'v4nxqhlyqp', 'wzmmz9fp6w', 'su67r6k2v3', 'yclnxrl5pm', 't38b2kh725', '7ug5zh24hu', 'gta9lk7p23', 'vutu7akeur',
  'y5ghdn5j9k', 'v9wttpbfk9', 'n38lu8286q', '47vhws6wlr', 'kbd757ywx3', '9t245vhmpl', 'a2p9lx4jpn', '22mmun2rn5',
  '44jx6755aq', 'k674qkevps', '4468km3ulz', '2u9pt9hc89', '8s468mfl3y', 'klf5c3l5u5', 'ppxm28t8ap', 'kbmxgpxpgc',
  'uw77j35x4d', '578prtvx9j', '4dzt52r2t5', 'tl55sbb4fm', 'c3frkrj4fj', 'e5fvkxwrpn', '8c4e2ghe7u', '3rd42ekr43',
  '97r2b46745', '3qcr597p9d',
].map((id) => `${id}.skadnetwork`);

// Must match store/compliance/apple-privacy-labels.md.
const P = {
  fn: 'NSPrivacyCollectedDataTypePurposeAppFunctionality',
  an: 'NSPrivacyCollectedDataTypePurposeAnalytics',
  ads: 'NSPrivacyCollectedDataTypePurposeThirdPartyAdvertising',
};
const collected = (type: string, linked: boolean, tracking: boolean, purposes: string[]) => ({
  NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${type}`,
  NSPrivacyCollectedDataTypeLinked: linked,
  NSPrivacyCollectedDataTypeTracking: tracking,
  NSPrivacyCollectedDataTypePurposes: purposes,
});

// FCM config: EAS file env var GOOGLE_SERVICES_JSON, else a local file if present (preview builds work without it).
const googleServicesFile =
  env.GOOGLE_SERVICES_JSON ?? (fs.existsSync(path.join(__dirname, 'google-services.json')) ? './google-services.json' : undefined);

// iOS Google Sign-In needs the reversed iOS client id as URL scheme.
const iosClientId = env.GOOGLE_IOS_CLIENT_ID ?? '4603457953-2ffhchc1f2bdkvljhd6cbo06a7c5ii28.apps.googleusercontent.com'; // public OAuth client id
const iosUrlScheme =
  env.GOOGLE_IOS_URL_SCHEME ??
  (iosClientId ? iosClientId.split('.').reverse().join('.') : 'com.googleusercontent.apps.REPLACE_WITH_IOS_CLIENT_ID');

const projectId = env.EAS_PROJECT_ID ?? '359e4d86-dc23-44b4-8001-14810d1ef1fd';

// Home screen widget. WIDGET_IOS=0 builds iOS without the widget target and its app group, i.e. with
// the same signing as 2.2.0 (docs/RELEASE-2.3.0.md).
const BUNDLE_ID = 'com.sedomem.onequestion';
const APP_GROUP = `group.${BUNDLE_ID}`;
const widgetIos = env.WIDGET_IOS !== '0';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'One Question',
  slug: 'one-question',
  owner: 'sedome',
  scheme: 'onequestion',
  version: '2.3.0',
  // OTA: only builds of the same store version take an update. The check runs in the background after
  // launch and the update applies on the next start, so a slow network never delays opening the app.
  runtimeVersion: { policy: 'appVersion' },
  updates: { url: `https://u.expo.dev/${projectId}`, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0 },
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: brand('icon.png', './assets/images/icon.png'),
  backgroundColor: '#0B1420',
  ios: {
    bundleIdentifier: BUNDLE_ID,
    buildNumber: '1', // initial value for EAS remote versioning
    supportsTablet: false,
    usesAppleSignIn: true,
    ...(widgetIos ? { entitlements: { 'com.apple.security.application-groups': [APP_GROUP] } } : {}),
    infoPlist: {
      NSLocationWhenInUseUsageDescription: LOCATION_TEXT,
      NSUserTrackingUsageDescription: TRACKING_TEXT,
      ITSAppUsesNonExemptEncryption: false,
    },
    privacyManifests: {
      NSPrivacyTracking: true,
      NSPrivacyTrackingDomains: ['googleadservices.com', 'googlesyndication.com', 'doubleclick.net'],
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1', ...(widgetIos ? ['1C8F.1'] : [])] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
      ],
      NSPrivacyCollectedDataTypes: [
        collected('EmailAddress', true, false, [P.fn]),
        collected('Name', true, false, [P.fn]),
        collected('UserID', true, false, [P.fn]),
        collected('DeviceID', true, true, [P.ads, P.fn, P.an]), // IDFA + expo-updates installation id
        collected('CoarseLocation', true, false, [P.fn, P.an]),
        collected('OtherUserContent', true, false, [P.fn]),
        collected('OtherDataTypes', true, false, [P.fn, P.an]),
        collected('ProductInteraction', false, true, [P.ads, P.an]),
        collected('AdvertisingData', true, true, [P.ads]),
        collected('CrashData', false, false, [P.fn, P.an]),
        collected('PerformanceData', false, false, [P.fn, P.an]),
      ],
    },
  },
  locales: { en: './locales/en.json', tr: './locales/tr.json' },
  android: {
    package: 'com.sedomem.onequestion',
    versionCode: 2, // initial value for EAS remote versioning (> live v1)
    ...(googleServicesFile ? { googleServicesFile } : {}),
    adaptiveIcon: {
      foregroundImage: brand('adaptive-icon-foreground.png', './assets/images/android-icon-foreground.png'),
      backgroundImage: brand('adaptive-icon-background.png', './assets/images/android-icon-background.png'),
      monochromeImage: './assets/images/android-icon-monochrome.png',
      backgroundColor: '#0B1420',
    },
    permissions: ['ACCESS_COARSE_LOCATION', 'com.google.android.gms.permission.AD_ID'],
    blockedPermissions: [
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      // expo-audio only plays short sounds: no recording (the only user of MODIFY_AUDIO_SETTINGS) and no media service.
      'android.permission.RECORD_AUDIO',
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
      'android.permission.FOREGROUND_SERVICE_MICROPHONE',
      'android.permission.FOREGROUND_SERVICE_LOCATION',
    ],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#0B1420',
        image: brand('adaptive-icon-foreground.png', './assets/images/splash-icon.png'),
        imageWidth: 200,
        dark: { backgroundColor: '#0B1420' },
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          compileSdkVersion: 37,
          targetSdkVersion: 36,
          // R8 is on for release builds; keep Room/WorkManager generated classes (instantiated by reflection).
          extraProguardRules: [
            '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
            '-keep class androidx.work.impl.WorkDatabase_Impl { *; }',
            '-keep class androidx.work.** { *; }',
            '-keep class androidx.room.** { *; }',
            '-dontwarn androidx.room.**',
            '-dontwarn androidx.work.**',
          ].join('\n'),
        },
      },
    ],
    ['@react-native-google-signin/google-signin', { iosUrlScheme }],
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: env.ADMOB_ANDROID_APP_ID ?? TEST.androidAppId,
        iosAppId: env.ADMOB_IOS_APP_ID ?? TEST.iosAppId,
        delayAppMeasurementInit: true,
        userTrackingUsageDescription: TRACKING_TEXT,
        skAdNetworkItems: SKADNETWORK_ITEMS,
      },
    ],
    [
      'expo-notifications',
      {
        icon: brand('notification-icon.png', './assets/images/android-icon-monochrome.png'),
        color: '#3CAFF6',
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission: LOCATION_TEXT,
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false,
      },
    ],
    [
      'expo-audio',
      { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false, enableBackgroundRecording: false },
    ],
    [
      './plugins/withTodayWidget',
      {
        ios: widgetIos,
        bundleIdentifier: `${BUNDLE_ID}.widget`,
        groupIdentifier: APP_GROUP,
        widgets: [
          {
            name: 'TodayWidget',
            displayName: 'One Question',
            // Shown in the widget gallery; Turkish is in ./locales/tr.json.
            description: "Today's question and your streak",
            ios: { supportedFamilies: ['systemSmall', 'systemMedium'] },
            // Opens at 4x2 and shrinks to 2x2. No `initialLayout`: with SDK 58's Metro, expo-widgets' registry
            // script fails with "__d is not defined" and breaks the native build.
            android: { minWidth: 110, minHeight: 110, targetCellWidth: 4, targetCellHeight: 2 },
          },
        ],
      },
    ],
    ['expo-tracking-transparency', { userTrackingPermission: TRACKING_TEXT }],
    'expo-apple-authentication',
    'expo-localization',
    'expo-sharing',
    'expo-web-browser',
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: {
    apiUrl: env.API_URL ?? 'https://still-dawn-6f56.sedomem.workers.dev',
    googleWebClientId: env.GOOGLE_WEB_CLIENT_ID ?? '4603457953-hk1vrm0aum86pc19pea0quib0am3s51t.apps.googleusercontent.com',
    googleIosClientId: iosClientId,
    widgetIos,
    iosAppStoreId: env.IOS_APP_STORE_ID ?? '',
    admob: {
      rewardedSuggest: {
        android: env.ADMOB_REWARDED_SUGGEST_ANDROID ?? TEST.rewardedAndroid,
        ios: env.ADMOB_REWARDED_SUGGEST_IOS ?? TEST.rewardedIos,
      },
      rewardedFreeze: {
        android: env.ADMOB_REWARDED_FREEZE_ANDROID ?? TEST.rewardedAndroid,
        ios: env.ADMOB_REWARDED_FREEZE_IOS ?? TEST.rewardedIos,
      },
      banner: {
        android: env.ADMOB_BANNER_ANDROID ?? TEST.bannerAndroid,
        ios: env.ADMOB_BANNER_IOS ?? TEST.bannerIos,
      },
    },
    eas: { projectId },
  },
});
