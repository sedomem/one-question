import { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } from 'expo-tracking-transparency';
import { Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  AdsConsent,
  AdsConsentPrivacyOptionsRequirementStatus,
  MaxAdContentRating,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';

import { AD_UNITS } from '@/lib/config';

let initPromise: Promise<boolean> | null = null;
let canRequest = false;
let initialized = false;
const listeners = new Set<(ok: boolean) => void>();

/** UMP consent → ATT (iOS) → SDK init. Safe to call many times. */
export function initAds(): Promise<boolean> {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const info = await AdsConsent.gatherConsent();
        canRequest = info.canRequestAds;
      } catch {
        // Consent form failed (offline etc.); use any consent obtained in a previous session.
        canRequest = await AdsConsent.getConsentInfo()
          .then((i) => i.canRequestAds)
          .catch(() => false);
      }
      if (Platform.OS === 'ios') {
        try {
          const t = await getTrackingPermissionsAsync();
          if (t.status === 'undetermined' && t.canAskAgain) await requestTrackingPermissionsAsync();
        } catch {
          /* ATT unavailable */
        }
      }
      if (canRequest) {
        // 13+ app: cap ad content at Teen. No child-directed / under-age-of-consent tags.
        await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.T });
        await mobileAds().initialize();
        initialized = true;
      }
      listeners.forEach((l) => l(canRequest));
      // Don't cache a failed init: consent may be granted later (privacy options, next launch).
      if (!canRequest) initPromise = null;
      return canRequest;
    })().catch(() => {
      initPromise = null;
      return false;
    });
  }
  return initPromise;
}

export const adsCanRequest = () => canRequest;
export function onAdsReady(cb: (ok: boolean) => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function privacyOptionsRequired() {
  try {
    const info = await AdsConsent.getConsentInfo();
    return info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  } catch {
    return false;
  }
}

export async function showPrivacyOptions() {
  const info = await AdsConsent.showPrivacyOptionsForm();
  canRequest = info.canRequestAds;
  if (canRequest && !initialized) initAds().catch(() => {});
}

export const bannerUnitId = () => (__DEV__ ? TestIds.ADAPTIVE_BANNER : AD_UNITS.banner);

export type RewardKind = 'suggest' | 'freeze';
export type RewardResult = 'earned' | 'dismissed' | 'failed';

/** Loads and shows a rewarded ad with SSV (userId=uid, customData=kind). */
export async function showRewarded(kind: RewardKind, uid: string): Promise<RewardResult> {
  const ok = await initAds();
  if (!ok) return 'failed';
  const unit = __DEV__ ? TestIds.REWARDED : kind === 'suggest' ? AD_UNITS.rewardedSuggest : AD_UNITS.rewardedFreeze;
  const ad = RewardedAd.createForAdRequest(unit, {
    serverSideVerificationOptions: { userId: uid, customData: kind },
  });
  return new Promise<RewardResult>((resolve) => {
    let earned = false;
    let settled = false;
    const subs: (() => void)[] = [];
    const done = (r: RewardResult) => {
      if (settled) return;
      settled = true;
      subs.forEach((u) => u());
      resolve(r);
    };
    const timeout = setTimeout(() => done('failed'), 30000);
    subs.push(() => clearTimeout(timeout));
    subs.push(
      ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
        clearTimeout(timeout);
        ad.show().catch(() => done('failed'));
      }),
    );
    subs.push(ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => (earned = true)));
    subs.push(ad.addAdEventListener(AdEventType.CLOSED, () => done(earned ? 'earned' : 'dismissed')));
    subs.push(ad.addAdEventListener(AdEventType.ERROR, () => done(earned ? 'earned' : 'failed')));
    ad.load();
  });
}
