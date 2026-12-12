import * as StoreReview from 'expo-store-review';
import { Linking, Platform } from 'react-native';

import { APP_STORE_ID } from '@/lib/config';

const ANDROID_ID = 'com.sedomem.onequestion';

/** Review page row is offered on Android always, on iOS only once an App Store id is configured. */
export const canOpenReviewPage = () => Platform.OS === 'android' || (Platform.OS === 'ios' && !!APP_STORE_ID);

/**
 * User-initiated only (Settings tap). Shows the native in-app review sheet when the OS allows it.
 * Returns false when nothing could be shown (the OS may also silently skip the sheet: that is by design).
 */
export async function requestNativeReview(): Promise<boolean> {
  try {
    if (!(await StoreReview.isAvailableAsync()) || !(await StoreReview.hasAction())) return false;
    await StoreReview.requestReview();
    return true;
  } catch {
    return false;
  }
}

/** Opens the store's review page (Play: market:// then https fallback; App Store: write-review action). */
export async function openReviewPage(): Promise<boolean> {
  try {
    if (Platform.OS === 'ios') {
      if (!APP_STORE_ID) return false;
      await Linking.openURL(`itms-apps://itunes.apple.com/app/id${APP_STORE_ID}?action=write-review`);
      return true;
    }
    try {
      await Linking.openURL(`market://details?id=${ANDROID_ID}`);
    } catch {
      await Linking.openURL(`https://play.google.com/store/apps/details?id=${ANDROID_ID}&showAllReviews=true`);
    }
    return true;
  } catch {
    return false;
  }
}
