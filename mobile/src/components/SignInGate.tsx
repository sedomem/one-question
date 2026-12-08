import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';

import { StateView } from './ui';

export function SignInGate() {
  const { d } = useI18n();
  const { colors } = useTheme();
  const { leaveGuest } = useAuth();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
      <View>
        <StateView
          icon={<Ionicons name="lock-closed-outline" size={44} color={colors.primary} />}
          title={d.gate.title}
          body={d.gate.body}
          action={d.gate.cta}
          onAction={leaveGuest}
        />
      </View>
    </SafeAreaView>
  );
}
