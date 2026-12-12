import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n';
import { countryName, flag } from '@/lib/countries';
import { COUNTRY_CODES } from '@/services/location';
import { radius, space, useTheme } from '@/theme';

import { Txt } from './ui';

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    .toLowerCase();

/** Full-screen searchable country list. Calls onSelect with an ISO alpha-2 code from the known list. */
export function CountryPicker({
  visible,
  onClose,
  onSelect,
  selected,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (code: string) => void;
  selected?: string;
}) {
  const { d, lang } = useI18n();
  const { colors } = useTheme();
  const [q, setQ] = useState('');
  const all = useMemo(
    () =>
      COUNTRY_CODES.map((code) => ({ code, name: countryName(code, lang) }))
        .map((c) => ({ ...c, key: norm(c.name) }))
        .sort((a, b) => a.name.localeCompare(b.name, lang)),
    [lang],
  );
  const list = useMemo(() => {
    const n = norm(q.trim());
    return n ? all.filter((c) => c.key.includes(n) || c.code.toLowerCase() === n) : all;
  }, [all, q]);

  const close = () => {
    setQ('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={styles.head}>
          <Txt v="title" style={{ flex: 1 }} accessibilityRole="header">
            {d.entry.pickerTitle}
          </Txt>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={d.common.close} style={styles.closeBtn}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={d.entry.search}
          placeholderTextColor={colors.text3}
          accessibilityLabel={d.entry.search}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
        />
        <FlatList
          data={list}
          keyExtractor={(c) => c.code}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(8) }}
          ListEmptyComponent={
            <Txt tone="text2" style={{ textAlign: 'center', marginTop: space(6) }}>
              {d.entry.noResults}
            </Txt>
          }
          renderItem={({ item }) => {
            const on = item.code === selected;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={item.name}
                onPress={() => {
                  setQ('');
                  onSelect(item.code);
                }}
                style={[styles.row, { borderBottomColor: colors.border }]}>
                <Txt v="h3">{flag(item.code)}</Txt>
                <Txt style={{ flex: 1, fontWeight: on ? '800' : '500' }}>{item.name}</Txt>
                {on ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}
              </Pressable>
            );
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', padding: space(4), gap: space(2) },
  closeBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  input: { marginHorizontal: space(4), marginBottom: space(2), minHeight: 48, borderRadius: radius.control, borderWidth: 1, paddingHorizontal: space(3), fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth },
});
