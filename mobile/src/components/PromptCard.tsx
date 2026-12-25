import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useI18n } from '@/i18n';
import { space, useTheme } from '@/theme';

import { Button, Card, Txt } from './ui';

/** Small non-blocking suggestion: icon, one sentence, one action, optional close. */
export function PromptCard({
  icon,
  title,
  body,
  action,
  onAction,
  loading,
  onDismiss,
  children,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  action: string;
  onAction: () => void;
  loading?: boolean;
  onDismiss?: () => void;
  children?: ReactNode;
}) {
  const { d } = useI18n();
  const { colors } = useTheme();
  return (
    <Card style={{ gap: space(3) }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space(3) }}>
        <Ionicons name={icon} size={24} color={colors.primary} />
        <View style={{ flex: 1, gap: space(1) }}>
          <Txt v="h3">{title}</Txt>
          <Txt v="small" tone="text2">
            {body}
          </Txt>
        </View>
        {onDismiss ? (
          <Pressable onPress={onDismiss} hitSlop={12} accessibilityRole="button" accessibilityLabel={d.flow.notNow}>
            <Ionicons name="close" size={20} color={colors.text3} />
          </Pressable>
        ) : null}
      </View>
      <Button kind="secondary" title={action} loading={loading} onPress={onAction} />
      {children}
    </Card>
  );
}
