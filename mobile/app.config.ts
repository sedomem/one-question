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

const LOCATION_TEXT =
  'One Question uses your approximate location to show which country/city answers come from. Only your city is stored — never your coordinates. / Cevapların hangi ülke ve şehirden geldiğini göstermek için yaklaşık konumun kullanılır; yalnızca şehir saklanır.';
const TRACKING_TEXT =
  'Your choice lets us show more relevant ads that keep One Question free. / Seçimin, One Question’ı ücretsiz tutan reklamların daha alakalı olmasını sağlar.';

// iOS Google Sign-In needs the reversed iOS client id as URL scheme.
const iosClientId = env.GOOGLE_IOS_CLIENT_ID ?? '';
const iosUrlScheme =
  env.GOOGLE_IOS_URL_SCHEME ??
  (iosClientId ? iosClientId.split('.').reverse().join('.') : 'com.googleusercontent.apps.REPLACE_WITH_IOS_CLIENT_ID');

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'One Question',
  slug: 'one-question',
  owner: 'sedome',
  scheme: 'onequestion',
  version: '2.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: brand('icon.png', './assets/images/icon.png'),
  backgroundColor: '#0B1420',
  ios: {
    bundleIdentifier: 'com.sedomem.onequestion',
    buildNumber: '1',
    supportsTablet: false,
    usesAppleSignIn: true,
    infoPlist: {
      NSLocationWhenInUseUsageDescription: LOCATION_TEXT,
      NSUserTrackingUsageDescription: TRACKING_TEXT,
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.sedomem.onequestion',
    versionCode: 2,
    adaptiveIcon: {
      foregroundImage: brand('adaptive-icon-foreground.png', './assets/images/android-icon-foreground.png'),
      backgroundImage: brand('adaptive-icon-background.png', './assets/images/android-icon-background.png'),
      monochromeImage: './assets/images/android-icon-monochrome.png',
      backgroundColor: '#0B1420',
    },
    permissions: ['ACCESS_COARSE_LOCATION'],
    blockedPermissions: ['android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_BACKGROUND_LOCATION'],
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
    eas: { projectId: env.EAS_PROJECT_ID ?? '359e4d86-dc23-44b4-8001-14810d1ef1fd' },
  },
});
