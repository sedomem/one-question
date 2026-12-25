import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';

import { useAuth } from '@/auth/AuthProvider';
import { useAppConfig } from '@/hooks/AppConfig';
import { adsCanRequest, bannerUnitId, initAds, onAdsReady } from '@/services/ads';
import { useTheme } from '@/theme';

/** Anchored adaptive banner. Only used on Archive, Leaderboard and Profile; never for guests (no ad SDK or consent there). */
export function BannerAdView() {
  return useAuth().isMember ? <Banner /> : null;
}

function Banner() {
  const { colors } = useTheme();
  const config = useAppConfig();
  const [ok, setOk] = useState(adsCanRequest());
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    initAds().then(setOk);
    const off = onAdsReady(setOk);
    return () => {
      off();
    };
  }, []);

  if (!ok || failed || config.data?.adsEnabled === false) return null;
  return (
    <View style={{ alignItems: 'center', backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border }}>
      <BannerAd unitId={bannerUnitId()} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} onAdFailedToLoad={() => setFailed(true)} />
    </View>
  );
}
