import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';

import { PromptCard } from './PromptCard';
import { StateView } from './ui';

const signIn = () => router.push('/sign-in');

/** Full-screen gate for member-only screens. */
export function SignInGate() {
  const { d } = useI18n();
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
      <View>
        <StateView
          icon={<Ionicons name="lock-closed-outline" size={44} color={colors.primary} />}
          title={d.gate.title}
          body={d.gate.body}
          action={d.gate.cta}
          onAction={signIn}
        />
      </View>
    </SafeAreaView>
  );
}

/** Takes the place of the comment list for guests. */
export function CommentsGate() {
  const { d } = useI18n();
  return <PromptCard icon="chatbubbles-outline" title={d.flow.commentsTitle} body={d.flow.commentsBody} action={d.flow.signInCta} onAction={signIn} />;
}
