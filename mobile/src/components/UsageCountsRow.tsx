import { Ionicons } from '@expo/vector-icons';
import { Switch, View } from 'react-native';

import { useI18n } from '@/i18n';
import { setUsage, useUsage } from '@/services/events';
import { space, useTheme } from '@/theme';

import { Txt } from './ui';

/** Settings: "Share anonymous usage counts" (also covers crash reports). `value`/`onChange` make it a plain switch for the welcome screen. */
export function UsageCountsRow({ value, onChange }: { value?: boolean; onChange?: (v: boolean) => void }) {
  const { d } = useI18n();
  const { colors } = useTheme();
  const saved = useUsage();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 52 }}>
      <Ionicons name="stats-chart-outline" size={20} color={colors.text2} />
      <View style={{ flex: 1 }}>
        <Txt>{d.flow.usage}</Txt>
        <Txt v="small" tone="text3">
          {d.flow.usageNote}
        </Txt>
      </View>
      <Switch
        value={value ?? saved}
        onValueChange={onChange ?? setUsage}
        trackColor={{ true: colors.primary, false: colors.surface2 }}
        accessibilityLabel={d.flow.usage}
        accessibilityHint={d.flow.usageNote}
      />
    </View>
  );
}
