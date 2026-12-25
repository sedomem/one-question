import { Ionicons } from '@expo/vector-icons';
import { Linking, View } from 'react-native';

import { useI18n } from '@/i18n';
import { STORE_URL } from '@/lib/config';
import { space, useTheme } from '@/theme';

import { Logo } from './Logo';
import { Button, StateView } from './ui';

export function FullScreen({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: space(4) }}>{children}</View>;
}

export function ForceUpdate() {
  const { d } = useI18n();
  return (
    <FullScreen>
      <StateView icon={<Logo size={88} />} title={d.update.title} body={d.update.body} action={d.update.cta} onAction={() => Linking.openURL(STORE_URL)} />
    </FullScreen>
  );
}

export function Maintenance({ onRetry }: { onRetry: () => void }) {
  const { d } = useI18n();
  const { colors } = useTheme();
  return (
    <FullScreen>
      <StateView
        icon={<Ionicons name="construct-outline" size={48} color={colors.accent} />}
        title={d.maintenance.title}
        body={d.maintenance.body}
        action={d.common.retry}
        onAction={onRetry}
      />
    </FullScreen>
  );
}

export function ProfileError({ onRetry, onSignOut }: { onRetry: () => void; onSignOut?: () => void }) {
  const { d } = useI18n();
  const { colors } = useTheme();
  return (
    <FullScreen>
      <StateView
        icon={<Ionicons name="cloud-offline-outline" size={48} color={colors.text3} />}
        title={d.common.networkError}
        action={d.common.retry}
        onAction={onRetry}
      />
      {onSignOut ? <Button kind="ghost" title={d.settings.signOut} onPress={onSignOut} style={{ marginHorizontal: space(8) }} /> : null}
    </FullScreen>
  );
}
