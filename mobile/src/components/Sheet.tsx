import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n';
import { radius, space, useTheme } from '@/theme';

import { Txt } from './ui';

export function Sheet({
  visible,
  onClose,
  title,
  children,
  scroll,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  scroll?: boolean;
}) {
  const { colors } = useTheme();
  const { d } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} accessibilityLabel={d.common.close} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, paddingBottom: insets.bottom + space(4), borderColor: colors.border },
            scroll && { maxHeight: '85%' },
          ]}>
          <View style={[styles.handle, { backgroundColor: colors.text3 }]} />
          {title ? (
            <Txt v="title" style={{ marginBottom: space(3) }}>
              {title}
            </Txt>
          ) : null}
          {scroll ? <ScrollView showsVerticalScrollIndicator={false}>{children}</ScrollView> : children}
        </View>
      </View>
    </Modal>
  );
}

export function SheetItem({
  label,
  icon,
  danger,
  onPress,
}: {
  label: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  danger?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.item, { backgroundColor: pressed ? colors.surface2 : 'transparent' }]}>
      {icon ? <Ionicons name={icon} size={20} color={danger ? colors.danger : colors.text2} /> : null}
      <Txt tone={danger ? 'danger' : 'text'}>{label}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radius.card + 8,
    borderTopRightRadius: radius.card + 8,
    paddingHorizontal: space(5),
    paddingTop: space(3),
    borderWidth: 1,
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, opacity: 0.5, marginBottom: space(4) },
  item: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 52, paddingHorizontal: space(2), borderRadius: radius.control },
});
