import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { Button, Chip, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { LABEL_MAX, labelKey } from '@/lib/friends';
import type { Question } from '@/lib/types';
import { radius, space, useTheme } from '@/theme';

/** Full screen (not a bottom sheet) so the keyboard never covers the name field. */
export function SendGuessModal({
  visible,
  onClose,
  question,
  optionText,
  suggestions,
  linkFor,
}: {
  visible: boolean;
  onClose: () => void;
  question: Question;
  optionText: string;
  suggestions: string[];
  linkFor: (questionId: string, label: string) => Promise<string>;
}) {
  const { d, f, loc, errorText } = useI18n();
  const { colors } = useTheme();
  const { me } = useAuth();
  const t = d.features;
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setLabel('');
    setError(null);
    onClose();
  };

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const url = await linkFor(question.id, label);
      const r = await Share.share({ message: f(t.friendMessage, { question: loc(question.text), url }) });
      if (r.action !== Share.dismissedAction) close();
    } catch (e) {
      setError(isApiError(e, 'LINK_LIMIT') ? t.friendTooMany : errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const steps = [t.friendHow1, t.friendHow2, f(t.friendHow3, { option: optionText })];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={styles.head}>
          <Txt v="title" style={{ flex: 1 }} accessibilityRole="header">
            {t.friendTitle}
          </Txt>
          <Pressable onPress={close} hitSlop={8} accessibilityRole="button" accessibilityLabel={d.common.close} style={styles.close}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={styles.body}>
          <View style={{ gap: space(2) }}>
            <Txt v="h3">{t.friendWho}</Txt>
            <TextInput
              value={label}
              onChangeText={setLabel}
              placeholder={t.friendWhoPlaceholder}
              placeholderTextColor={colors.text3}
              accessibilityLabel={`${t.friendWho} ${t.friendWhoPlaceholder}`}
              maxLength={LABEL_MAX}
              autoCorrect={false}
              returnKeyType="done"
              style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            />
            {suggestions.length ? (
              <View style={styles.chips}>
                {suggestions.map((s) => (
                  <Chip key={s} label={s} selected={labelKey(s) === labelKey(label)} onPress={() => setLabel(s)} />
                ))}
              </View>
            ) : null}
            <Txt v="small" tone="text2">
              {t.friendWhoNote}
            </Txt>
          </View>

          <View style={[styles.how, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Txt v="h3">{t.friendHowTitle}</Txt>
            {steps.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: space(3) }}>
                <View style={[styles.stepDot, { backgroundColor: i === 2 ? colors.accent : colors.primary }]} />
                <Txt style={{ flex: 1 }}>{s}</Txt>
              </View>
            ))}
            <Txt v="small" tone="text2">
              {me?.nickname ? `${f(t.friendNamed, { name: me.nickname })} ` : ''}
              {t.friendAnyone}
            </Txt>
          </View>

          {error ? (
            <Txt tone="danger" accessibilityRole="alert">
              {error}
            </Txt>
          ) : null}
          <Button
            title={t.friendSend}
            loading={busy}
            icon={<Ionicons name="share-social-outline" size={18} color={colors.onPrimary} />}
            onPress={send}
          />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', padding: space(4), gap: space(2) },
  close: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: space(4), paddingBottom: space(8), gap: space(5) },
  input: { minHeight: 52, borderRadius: radius.control, borderWidth: 1, paddingHorizontal: space(4), fontSize: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  how: { gap: space(3), padding: space(4), borderRadius: radius.card, borderWidth: 1 },
  stepDot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
});
