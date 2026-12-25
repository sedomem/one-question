import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { type ShareFormat, type ShareInput, shareCaptured, shareText, useCountryGap, useShareContent } from '@/hooks/share';
import { useI18n } from '@/i18n';
import { track } from '@/services/events';
import { radius, space, useTheme } from '@/theme';

import { Sheet } from './Sheet';
import { CARD_WIDTH, ShareCardView } from './ShareCard';
import { Button, Txt } from './ui';

export function ShareSheet({ visible, onClose, ...input }: ShareInput & { visible: boolean; onClose: () => void }) {
  const { d } = useI18n();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const view = useRef<any>(null);
  const [format, setFormat] = useState<ShareFormat>(input.myOption ? 'mine' : 'world');
  const [cardH, setCardH] = useState(0);
  const [busy, setBusy] = useState(false);
  // Only the gap format needs the network; fetch lazily when the sheet is open.
  const { state, gap } = useCountryGap(input.question.id, input.country, visible);
  const gapReady = state === 'ready' && !!gap;
  const active: ShareFormat = format === 'gap' && !gapReady ? (input.myOption ? 'mine' : 'world') : format;
  const { message } = useShareContent(input, active, gap);

  const scale = Math.min(1, (width - space(10)) / CARD_WIDTH);
  const note =
    state === 'loading'
      ? d.sharing.gapLoading
      : state === 'error'
        ? d.sharing.gapError
        : state === 'unavailable'
          ? input.country
            ? d.sharing.gapNotEnough
            : d.sharing.gapNoCountry
          : '';

  const formats: { id: ShareFormat; label: string; off?: boolean }[] = [
    { id: 'mine', label: d.sharing.formatMine, off: !input.myOption },
    { id: 'world', label: d.sharing.formatWorld },
    { id: 'gap', label: d.sharing.formatGap, off: !gapReady },
  ];

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      track('share_done');
    } catch {
      /* user dismissed */
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={d.sharing.title} scroll>
      <View accessibilityRole="radiogroup" style={styles.formats}>
        {formats.map((x) => {
          const sel = active === x.id;
          return (
            <Pressable
              key={x.id}
              accessibilityRole="radio"
              accessibilityLabel={x.label}
              accessibilityState={{ selected: sel, disabled: !!x.off }}
              disabled={x.off}
              onPress={() => setFormat(x.id)}
              style={[
                styles.fmt,
                { backgroundColor: sel ? colors.primary : colors.surface2, borderColor: sel ? colors.primary : colors.border, opacity: x.off ? 0.45 : 1 },
              ]}>
              <Txt v="small" numberOfLines={2} style={{ color: sel ? colors.onPrimary : colors.text, textAlign: 'center', fontWeight: '700' }}>
                {x.label}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      {note ? (
        <Txt v="small" tone="text3" accessibilityLiveRegion="polite" style={{ marginBottom: space(2) }}>
          {note}
        </Txt>
      ) : null}

      <View
        accessible
        accessibilityLabel={`${d.sharing.previewLabel}: ${message}`}
        style={{ width: CARD_WIDTH * scale, height: cardH * scale || undefined, alignSelf: 'center', overflow: 'hidden', borderRadius: 24 * scale }}>
        <View
          style={{
            width: CARD_WIDTH,
            transform: [{ translateX: -(CARD_WIDTH * (1 - scale)) / 2 }, { translateY: -(cardH * (1 - scale)) / 2 }, { scale }],
          }}
          onLayout={(e) => setCardH(e.nativeEvent.layout.height)}>
          <ShareCardView ref={view} {...input} format={active} gap={gap} />
        </View>
      </View>

      <View style={{ gap: space(2), marginTop: space(4) }}>
        <Button
          title={d.sharing.shareImage}
          loading={busy}
          icon={<Ionicons name="share-social-outline" size={18} color={colors.onPrimary} />}
          onPress={() => run(() => shareCaptured(view, message))}
        />
        <Button kind="ghost" title={d.sharing.shareLink} disabled={busy} onPress={() => run(() => shareText(message))} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  formats: { flexDirection: 'row', gap: space(2), marginBottom: space(3) },
  fmt: { flex: 1, minHeight: 48, borderRadius: radius.control, borderWidth: 1, paddingHorizontal: space(2), alignItems: 'center', justifyContent: 'center' },
});
