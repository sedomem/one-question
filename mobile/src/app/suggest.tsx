import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useToast } from '@/components/Toast';
import { Button, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { radius, space, useTheme } from '@/theme';

export default function Suggest() {
  const { d, f, errorText } = useI18n();
  const { colors } = useTheme();
  const { me, setMe } = useAuth();
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const len = text.trim().length;
  const credits = me?.suggestCredits ?? 0;

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ suggestCredits?: number }>('/v1/suggestions', { method: 'POST', body: { text: text.trim() } });
      setMe((m) => (m ? { ...m, suggestCredits: r.suggestCredits ?? Math.max(0, credits - 1) } : m));
      toast(d.suggest.sent);
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: d.suggest.title }} />
      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(3) }} keyboardShouldPersistTaps="handled">
        <Txt tone="text2">{f(d.profile.suggestCredits, { n: credits })}</Txt>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={d.suggest.placeholder}
          placeholderTextColor={colors.text3}
          multiline
          maxLength={200}
          autoFocus
          accessibilityLabel={d.suggest.placeholder}
          style={{
            minHeight: 140,
            borderRadius: radius.control,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            color: colors.text,
            padding: space(4),
            fontSize: 17,
            textAlignVertical: 'top',
          }}
        />
        <Txt v="small" tone="text3">
          {d.suggest.hint} ({len}/200)
        </Txt>
        {credits <= 0 ? <Txt tone="accent">{d.suggest.noCredit}</Txt> : null}
        {error ? (
          <Txt tone="danger" accessibilityRole="alert">
            {error}
          </Txt>
        ) : null}
        <Button title={d.suggest.send} disabled={len < 10 || len > 200 || credits <= 0} loading={busy} onPress={send} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
