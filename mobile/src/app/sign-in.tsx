import { Ionicons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { Logo } from '@/components/Logo';
import { Button, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { GOOGLE_WEB_CLIENT_ID, LEGAL } from '@/lib/config';
import { track } from '@/services/events';
import { hasPendingAnswer } from '@/services/pendingAnswer';
import { radius, space, useTheme } from '@/theme';

export default function SignIn() {
  const { d } = useI18n();
  const { colors, isDark } = useTheme();
  const { signInGoogle, signInApple, continueAsGuest, guest, isAnonymous } = useAuth();
  const [busy, setBusy] = useState<'google' | 'apple' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appleOk, setAppleOk] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    hasPendingAnswer().then(setPending);
    track('signup_view');
  }, []);

  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleOk).catch(() => {});
  }, []);

  const run = async (kind: 'google' | 'apple') => {
    setError(null);
    if (kind === 'google' && !GOOGLE_WEB_CLIENT_ID) return setError(d.signIn.googleMissing);
    setBusy(kind);
    try {
      await (kind === 'google' ? signInGoogle() : signInApple());
    } catch (e: any) {
      // Code is shown so a failure can be diagnosed from a screenshot (e.g. 10 = DEVELOPER_ERROR: SHA-1 not registered).
      const code = e?.code ?? e?.message ?? '';
      setError(code ? `${d.signIn.failed} (${String(code).slice(0, 60)})` : d.signIn.failed);
    } finally {
      setBusy(null);
    }
  };

  // Opened by a guest: go back to where they were. Otherwise (first screen, or after signing out, when screens
  // of the old session can still be underneath) start browsing.
  const skip = () => {
    if ((guest || isAnonymous) && router.canGoBack()) return router.back();
    continueAsGuest();
    router.dismissTo('/');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={styles.hero}>
        <Logo size={112} />
        <Txt v="hero" style={{ textAlign: 'center', marginTop: space(6) }} accessibilityRole="header">
          {d.signIn.title}
        </Txt>
        {pending ? (
          <View accessible accessibilityLiveRegion="polite" style={{ marginTop: space(2) }}>
            <Txt tone="primary" style={{ textAlign: 'center', fontWeight: '700' }}>
              {d.entry.signInToSave}
            </Txt>
            <Txt v="small" tone="text2" style={{ textAlign: 'center', marginTop: space(1) }}>
              {d.entry.signInToSaveBody}
            </Txt>
          </View>
        ) : null}
        <Txt tone="text2" style={{ textAlign: 'center', marginTop: space(2) }}>
          {d.signIn.subtitle}
        </Txt>
      </ScrollView>
      <View style={styles.actions}>
        {appleOk ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={isDark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={radius.control}
            style={{ height: 52 }}
            onPress={() => !busy && run('apple')}
          />
        ) : null}
        <Button
          kind="secondary"
          title={d.signIn.google}
          loading={busy === 'google'}
          disabled={!!busy}
          icon={<Ionicons name="logo-google" size={18} color={colors.text} />}
          onPress={() => run('google')}
        />
        {error ? (
          <Txt v="small" tone="danger" style={{ textAlign: 'center' }} accessibilityRole="alert">
            {error}
          </Txt>
        ) : null}
        <Button kind="ghost" title={d.signIn.guest} disabled={!!busy} onPress={skip} />
        <Txt v="tiny" tone="text3" style={{ textAlign: 'center', marginTop: space(2) }}>
          {d.signIn.legal}
        </Txt>
        <View style={styles.links}>
          <Txt v="small" tone="primary" accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)}>
            {d.setup.terms}
          </Txt>
          <Txt v="small" tone="primary" accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)}>
            {d.setup.privacy}
          </Txt>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(8) },
  actions: { padding: space(5), gap: space(3) },
  links: { flexDirection: 'row', justifyContent: 'center', gap: space(5) },
});
