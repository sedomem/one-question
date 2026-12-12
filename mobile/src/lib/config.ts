import Constants from 'expo-constants';
import { Platform } from 'react-native';

type PlatformIds = { android: string; ios: string };
interface Extra {
  apiUrl: string;
  googleWebClientId: string;
  googleIosClientId: string;
  iosAppStoreId?: string;
  admob: { rewardedSuggest: PlatformIds; rewardedFreeze: PlatformIds; banner: PlatformIds };
  eas?: { projectId?: string };
}

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;
const pick = (ids?: PlatformIds) => (ids ? (Platform.OS === 'ios' ? ids.ios : ids.android) : '');

export const API_URL = (extra.apiUrl ?? 'https://still-dawn-6f56.sedomem.workers.dev').replace(/\/$/, '');
export const GOOGLE_WEB_CLIENT_ID = extra.googleWebClientId ?? '';
export const GOOGLE_IOS_CLIENT_ID = extra.googleIosClientId ?? '';
export const EAS_PROJECT_ID = extra.eas?.projectId ?? Constants.easConfig?.projectId;
export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

export const AD_UNITS = {
  rewardedSuggest: pick(extra.admob?.rewardedSuggest),
  rewardedFreeze: pick(extra.admob?.rewardedFreeze),
  banner: pick(extra.admob?.banner),
};

/** App Store numeric id (env IOS_APP_STORE_ID at build time). Empty until the iOS app is live: the iOS review row stays hidden. */
export const APP_STORE_ID = extra.iosAppStoreId ?? '';

export const STORE_URL =
  Platform.OS === 'ios'
    ? extra.iosAppStoreId
      ? `https://apps.apple.com/app/id${extra.iosAppStoreId}`
      : 'https://apps.apple.com/search?term=One%20Question'
    : 'https://play.google.com/store/apps/details?id=com.sedomem.onequestion';

export const LEGAL = {
  privacy: `${API_URL}/legal/privacy`,
  terms: `${API_URL}/legal/terms`,
};

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAfC9O9Wt_6VZCel9P6CMUlOaKScXowMeU',
  authDomain: 'one-question-8e3bc.firebaseapp.com',
  projectId: 'one-question-8e3bc',
  storageBucket: 'one-question-8e3bc.firebasestorage.app',
  messagingSenderId: '4603457953',
  appId: '1:4603457953:web:d26c47589086ab78559be0',
};
