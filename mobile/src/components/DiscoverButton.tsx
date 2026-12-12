import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';

import { Button } from './ui';

/** Entry point to the Discover the World screen for a question. */
export function DiscoverButton({ questionId }: { questionId: string }) {
  const router = useRouter();
  const { d } = useI18n();
  const { colors } = useTheme();
  return (
    <Button
      kind="secondary"
      title={d.discover.title}
      accessibilityHint={d.discover.subtitle}
      icon={<Ionicons name="earth" size={20} color={colors.primary} />}
      onPress={() => router.push({ pathname: '/discover', params: { questionId } })}
    />
  );
}
