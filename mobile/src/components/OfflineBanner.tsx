import { useNetworkState } from 'expo-network';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n';
import { space, useTheme } from '@/theme';

import { Txt } from './ui';

export function OfflineBanner() {
  const net = useNetworkState();
  const { d } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const offline = net.isConnected === false || net.isInternetReachable === false;
  if (!offline) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        paddingTop: insets.top + space(1),
        paddingBottom: space(2),
        paddingHorizontal: space(4),
        backgroundColor: colors.danger,
        zIndex: 100,
      }}>
      <Txt v="small" tone="onPrimary" style={{ textAlign: 'center' }}>
        {d.common.offline}
      </Txt>
    </View>
  );
}
