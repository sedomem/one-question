import { router } from 'expo-router';

import { useDismissible } from '@/hooks/useDismissible';
import { useI18n } from '@/i18n';

import { PromptCard } from './PromptCard';

/** Shown to guests after a reveal. Closing it hides it for a few days. */
export function SignUpCard() {
  const { d } = useI18n();
  const [visible, dismiss] = useDismissible('signup', 3);
  if (!visible) return null;
  return (
    <PromptCard
      icon="flame-outline"
      title={d.flow.signUpTitle}
      body={d.flow.signUpBody}
      action={d.flow.signUpCta}
      onAction={() => router.push('/sign-in')}
      onDismiss={dismiss}
    />
  );
}
