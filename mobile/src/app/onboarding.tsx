import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { AnimatedGlobe } from '@/components/AnimatedGlobe';
import { LegalConsent } from '@/components/LegalConsent';
import { Button, Txt } from '@/components/ui';
import { UsageCountsRow } from '@/components/UsageCountsRow';
import { useI18n } from '@/i18n';
import { setUsage, track, useUsage } from '@/services/events';
import { space, useTheme } from '@/theme';

/** The only screen before today's question. */
export default function Welcome() {
  const { d } = useI18n();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { completeOnboarding, continueAsGuest, confirmAge } = useAuth();

  const usageDefault = useUsage();
  const [usage, setUsageChoice] = useState<boolean>();

  // Both ways out of this screen save the switch; nothing is recorded before that.
  const saveUsage = () => setUsage(usage ?? usageDefault);
  const start = () => {
    saveUsage().then(() => track('onboarding_done'));
    confirmAge();
    continueAsGuest();
    completeOnboarding();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={styles.hero}>
        <AnimatedGlobe size={Math.min(220, width * 0.55)} />
        <Txt v="hero" style={{ textAlign: 'center', marginTop: space(8) }} accessibilityRole="header">
          {d.flow.welcomeTitle}
        </Txt>
        <Txt tone="text2" style={{ textAlign: 'center', marginTop: space(3), fontSize: 16, lineHeight: 23 }}>
          {d.flow.welcomeBody}
        </Txt>
      </ScrollView>
      <View style={styles.actions}>
        <UsageCountsRow value={usage ?? usageDefault} onChange={setUsageChoice} />
        <LegalConsent text={d.flow.consentContinue} />
        <Button title={d.flow.start} onPress={start} />
        {/* Without the guest flag the sign-in screen is next. */}
        <Button
          kind="ghost"
          title={d.flow.haveAccount}
          onPress={() => {
            saveUsage();
            completeOnboarding();
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: space(8) },
  actions: { padding: space(5), gap: space(3) },
});
