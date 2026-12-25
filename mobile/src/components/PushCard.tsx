import { useEffect, useState } from 'react';

import { useToast } from '@/components/Toast';
import { useI18n } from '@/i18n';
import { track } from '@/services/events';
import { canOfferPush, loadNotifPrefs, markPushAsked, registerPush, saveNotifPrefs } from '@/services/push';

import { PromptCard } from './PromptCard';

/** Asks for notification permission in context (after a reveal). Offered once; Settings stays available. */
export function PushCard() {
  const { d, lang } = useI18n();
  const toast = useToast();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    canOfferPush().then((ok) => {
      setVisible(ok);
      if (ok) track('push_prompt');
    });
  }, []);

  if (!visible) return null;
  const close = () => {
    markPushAsked();
    setVisible(false);
  };
  const accept = async () => {
    setBusy(true);
    // Saying yes here also turns the reminder back on if it was switched off in Settings.
    const prefs = { ...(await loadNotifPrefs()), enabled: true };
    await saveNotifPrefs(prefs);
    const ok = await registerPush(lang, prefs, true, () => track('push_granted')).catch(() => false);
    setBusy(false);
    close();
    if (ok) toast(d.flow.pushDone);
  };
  return (
    <PromptCard
      icon="notifications-outline"
      title={d.flow.pushTitle}
      body={d.flow.pushBody}
      action={d.flow.pushYes}
      loading={busy}
      onAction={accept}
      onDismiss={close}
    />
  );
}
