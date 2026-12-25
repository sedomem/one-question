import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n';
import { api, isApiError } from '@/lib/api';
import { LEGAL } from '@/lib/config';
import { GENDERS, LANGUAGES, type Gender, type Lang, type UserProfile } from '@/lib/types';
import { radius, space, useTheme } from '@/theme';

import { Sheet, SheetItem } from './Sheet';
import { Button, Chip, SectionTitle, Txt } from './ui';

const NICK_RE = /^[\p{L}\p{N}_.]{3,20}$/u;

export function ProfileForm({ mode, onDone }: { mode: 'setup' | 'edit'; onDone?: () => void }) {
  const { d, lang, setLang, errorText } = useI18n();
  const { colors } = useTheme();
  const { me, refreshMe, signOut } = useAuth();
  const [nickname, setNickname] = useState(me?.nickname ?? '');
  const [pLang, setPLang] = useState<Lang>(me?.lang ?? lang);
  const [gender, setGender] = useState<Gender | undefined>(me?.gender);
  const [birthYear, setBirthYear] = useState<number | undefined>(me?.birthYear);
  const [age13, setAge13] = useState(mode === 'edit');
  const [yearsOpen, setYearsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const thisYear = new Date().getFullYear();
  const years = useMemo(() => Array.from({ length: 88 }, (_, i) => thisYear - 13 - i), [thisYear]);
  const nickOk = NICK_RE.test(nickname.trim());
  const valid = nickOk && age13;

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      await api<UserProfile>('/v1/profile', {
        method: 'POST',
        body: { nickname: nickname.trim(), lang: pLang, gender, birthYear, ageConfirmed: true },
      });
      setLang(pLang);
      await refreshMe();
      onDone?.();
    } catch (e) {
      setError(
        isApiError(e, 'NICKNAME_TAKEN') ? d.setup.nicknameTaken : isApiError(e, 'NICKNAME_REJECTED') ? d.setup.nicknameRejected : errorText(e),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: space(5), gap: space(5) }} keyboardShouldPersistTaps="handled">
        {mode === 'setup' ? (
          <View style={{ gap: space(1) }}>
            <Txt v="hero" accessibilityRole="header">
              {d.setup.title}
            </Txt>
            <Txt tone="text2">{d.setup.subtitle}</Txt>
          </View>
        ) : null}

        <View>
          <SectionTitle>{d.setup.nickname}</SectionTitle>
          <TextInput
            value={nickname}
            onChangeText={setNickname}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
            accessibilityLabel={d.setup.nickname}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: nickname && !nickOk ? colors.danger : colors.border }]}
          />
          <Txt v="small" tone={nickname && !nickOk ? 'danger' : 'text3'} style={{ marginTop: 6 }}>
            {nickname && !nickOk ? d.setup.nicknameInvalid : d.setup.nicknameHint}
          </Txt>
          <Txt v="small" tone="text3" style={{ marginTop: 6 }}>
            {d.flow.nicknameAi}{' '}
            <Txt v="small" tone="primary" accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)}>
              {d.setup.privacy}
            </Txt>
          </Txt>
        </View>

        <View>
          <SectionTitle>{d.setup.language}</SectionTitle>
          <View style={styles.row}>
            {LANGUAGES.map((l) => (
              <Chip key={l.id} label={l.label} selected={pLang === l.id} onPress={() => setPLang(l.id)} />
            ))}
          </View>
        </View>

        <View>
          <SectionTitle>
            {d.setup.gender} · {d.common.optional}
          </SectionTitle>
          <View style={styles.row}>
            {GENDERS.map((g) => (
              <Chip key={g} label={d.setup[g]} selected={gender === g} onPress={() => setGender(gender === g ? undefined : g)} />
            ))}
          </View>
        </View>

        <View>
          <SectionTitle>
            {d.setup.birthYear} · {d.common.optional}
          </SectionTitle>
          <Pressable
            onPress={() => setYearsOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={d.setup.birthYear}
            style={[styles.input, styles.select, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Txt tone={birthYear ? 'text' : 'text3'}>{birthYear ?? d.setup.birthYearNone}</Txt>
            <Ionicons name="chevron-down" size={18} color={colors.text3} />
          </Pressable>
          <Txt v="small" tone="text3" style={{ marginTop: 6 }}>
            {d.setup.statsNote}
          </Txt>
        </View>

        {mode === 'setup' ? (
          <Pressable
            onPress={() => setAge13(!age13)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: age13 }}
            style={styles.check}>
            <View style={[styles.box, { borderColor: age13 ? colors.primary : colors.text3, backgroundColor: age13 ? colors.primary : 'transparent' }]}>
              {age13 ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
            </View>
            <Txt style={{ flex: 1 }}>{d.setup.ageConfirm}</Txt>
          </Pressable>
        ) : null}

        <Txt v="small" tone="text2">
          {d.setup.agree}{' '}
          <Txt v="small" tone="primary" accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)}>
            {d.setup.privacy}
          </Txt>{' '}
          {d.setup.and}{' '}
          <Txt v="small" tone="primary" accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)}>
            {d.setup.terms}
          </Txt>
        </Txt>

        {error ? (
          <Txt tone="danger" accessibilityRole="alert">
            {error}
          </Txt>
        ) : null}
        <Button title={mode === 'setup' ? d.setup.submit : d.common.save} disabled={!valid} loading={busy} onPress={submit} />
        {mode === 'setup' ? <Button kind="ghost" title={d.settings.signOut} disabled={busy} onPress={() => signOut().catch(() => {})} /> : null}
      </ScrollView>

      <Sheet visible={yearsOpen} onClose={() => setYearsOpen(false)} title={d.setup.birthYear} scroll>
        <SheetItem
          label={d.setup.birthYearNone}
          onPress={() => {
            setBirthYear(undefined);
            setYearsOpen(false);
          }}
        />
        {years.map((y) => (
          <SheetItem
            key={y}
            label={String(y)}
            icon={y === birthYear ? 'checkmark' : undefined}
            onPress={() => {
              setBirthYear(y);
              setYearsOpen(false);
            }}
          />
        ))}
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 52, borderRadius: radius.control, borderWidth: 1, paddingHorizontal: space(4), fontSize: 16 },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  check: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
