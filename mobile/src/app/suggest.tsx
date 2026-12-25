import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useToast } from '@/components/Toast';
import { Button, Txt } from '@/components/ui';
import { useAiConsent } from '@/hooks/useAiConsent';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { radius, space, useTheme } from '@/theme';

export default function Suggest() {
  const { d, f, errorText } = useI18n();
  const { colors } = useTheme();
  const { me, setMe } = useAuth();
  const toast = useToast();
  const consent = useAiConsent();
  const [text, setText] = useState('');
  // No default: whether the name is published must be the user's own choice.
  const [showName, setShowName] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const len = text.trim().length;
  const credits = me?.suggestCredits ?? 0;

  const choices = [
    { value: true, title: d.features.suggestNameYes, hint: f(d.features.suggestNameYesHint, { name: me?.nickname ?? '' }) },
    { value: false, title: d.features.suggestNameNo, hint: d.features.suggestNameNoHint },
  ];

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      // Suggestions are checked by an AI provider: ask once, send nothing if declined.
      if (!(await consent.ensure())) return;
      const r = await api<{ suggestCredits?: number }>('/v1/suggestions', { method: 'POST', body: { text: text.trim(), showName } });
      setMe((m) => (m ? { ...m, suggestCredits: r.suggestCredits ?? Math.max(0, credits - 1) } : m));
      toast(showName ? d.features.suggestSentNamed : d.features.suggestSentAnon);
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
        <View accessibilityRole="radiogroup" accessibilityLabel={d.features.suggestNameTitle} style={{ gap: space(2), marginTop: space(2) }}>
          <Txt v="h3">{d.features.suggestNameTitle}</Txt>
          {choices.map((c) => {
            const on = showName === c.value;
            return (
              <Pressable
                key={c.title}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${c.title}. ${c.hint}`}
                onPress={() => setShowName(c.value)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space(3),
                  minHeight: 60,
                  paddingHorizontal: space(4),
                  paddingVertical: space(2),
                  borderRadius: radius.control,
                  borderWidth: 1,
                  borderColor: on ? colors.primary : colors.border,
                  backgroundColor: on ? colors.primary + '1A' : colors.surface,
                }}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? colors.primary : colors.text3} />
                <View style={{ flex: 1 }}>
                  <Txt style={{ fontWeight: '700' }}>{c.title}</Txt>
                  <Txt v="small" tone="text2">
                    {c.hint}
                  </Txt>
                </View>
              </Pressable>
            );
          })}
        </View>
        {len >= 10 && showName === null && credits > 0 ? (
          <Txt v="small" tone="text2">
            {d.features.suggestNameRequired}
          </Txt>
        ) : null}
        {credits <= 0 ? <Txt tone="accent">{d.suggest.noCredit}</Txt> : null}
        {error ? (
          <Txt tone="danger" accessibilityRole="alert">
            {error}
          </Txt>
        ) : null}
        <Button title={d.suggest.send} disabled={len < 10 || len > 200 || credits <= 0 || showName === null} loading={busy} onPress={send} />
      </ScrollView>
      {consent.dialog}
    </KeyboardAvoidingView>
  );
}
