import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileForm } from '@/components/ProfileForm';
import { track } from '@/services/events';
import { useTheme } from '@/theme';

export default function ProfileSetup() {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ProfileForm mode="setup" onDone={() => track('signup_done')} />
    </SafeAreaView>
  );
}
