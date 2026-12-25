import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { appleDeletionCode, useAuth } from '@/auth/AuthProvider';
import { useToast } from '@/components/Toast';
import { clearAiConsent } from '@/hooks/useAiConsent';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { clearLocationCache } from '@/services/location';
import { clearPendingAnswer } from '@/services/pendingAnswer';

/** What this account or guest left on the device. Friend labels are names typed about other people. */
async function clearLocalData() {
  await Promise.all([clearLocationCache(), clearPendingAnswer(), clearAiConsent()]);
  await AsyncStorage.multiRemove(['oq:friendLabels', 'oq:friendSeen', 'oq:card:signup', 'oq:card:city']).catch(() => {});
}

/** Two confirmations, then deletes the account (or the guest session) and signs out. A guest lands on Today again. */
export function useDeleteAccount(): () => void {
  const { d, errorText } = useI18n();
  const { isMember, signOut } = useAuth();
  const toast = useToast();

  const run = async () => {
    try {
      const appleAuthorizationCode = await appleDeletionCode();
      if (appleAuthorizationCode === null) return; // Apple prompt cancelled → abort deletion
      await api('/v1/account', { method: 'DELETE', body: appleAuthorizationCode ? { appleAuthorizationCode } : undefined });
      await clearLocalData();
      toast(isMember ? d.settings.deleted : d.flow.guestDeleted);
      await signOut();
      // The guest keeps the same screens, so nothing else leaves Settings or Profile.
      if (!isMember) {
        if (router.canDismiss()) router.dismissAll();
        router.navigate('/');
      }
    } catch (e) {
      toast(errorText(e));
    }
  };

  return () =>
    Alert.alert(isMember ? d.settings.delete1Title : d.flow.deleteGuestTitle, isMember ? d.settings.delete1Body : d.flow.deleteGuestBody, [
      { text: d.common.cancel, style: 'cancel' },
      {
        text: d.common.continue,
        style: 'destructive',
        onPress: () =>
          Alert.alert(d.settings.delete2Title, d.settings.delete2Body, [
            { text: d.common.cancel, style: 'cancel' },
            { text: d.settings.deleteConfirm, style: 'destructive', onPress: run },
          ]),
      },
    ]);
}
