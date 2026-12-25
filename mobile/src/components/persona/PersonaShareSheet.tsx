import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Logo } from '@/components/Logo';
import { CARD_WIDTH } from '@/components/ShareCard';
import { Sheet } from '@/components/Sheet';
import { Button, Txt } from '@/components/ui';
import { shareCaptured, shareUrl } from '@/hooks/share';
import { useI18n } from '@/i18n';
import { utcDate } from '@/lib/date';
import type { PersonaType } from '@/lib/persona';
import { track } from '@/services/events';
import { dark, space, useTheme } from '@/theme';

import { PersonaEmblem } from './PersonaEmblem';

const SIDE = CARD_WIDTH;
/** view-shot takes logical pixels: 1080 physical pixels on every device. */
const CAPTURE = 1080 / PixelRatio.get();

/** Square card, always dark brand styling. No URL and no nickname on the image. */
const PersonaShareCard = forwardRef<any, { type: PersonaType; detail: string }>(function PersonaShareCard({ type, detail }, ref) {
  const { d, upper } = useI18n();
  const p = d.features.personaTypes[type];
  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.brand}>
        <Logo size={32} />
        <Txt v="h3" maxFontSizeMultiplier={1} style={{ color: dark.text }}>
          One Question
        </Txt>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <PersonaEmblem type={type} size={120} crowd={dark.primary} me={dark.accent} />
      </View>
      <Txt v="tiny" maxFontSizeMultiplier={1} style={{ color: dark.accent, letterSpacing: 0.8 }}>
        {upper(d.features.personaCardLabel)}
      </Txt>
      <Txt v="display" maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit style={{ color: dark.text }}>
        {p.name}
      </Txt>
      <Txt maxFontSizeMultiplier={1} style={{ color: dark.text2, marginTop: space(1) }}>
        {p.line}
      </Txt>
      <View style={styles.footer}>
        <Txt v="small" maxFontSizeMultiplier={1} numberOfLines={1} style={{ color: dark.text2, flex: 1 }}>
          {detail}
        </Txt>
        <Txt v="small" maxFontSizeMultiplier={1} style={{ color: dark.text, fontWeight: '700' }}>
          {d.features.personaCardCta}
        </Txt>
      </View>
    </View>
  );
});

export function PersonaShareSheet({ visible, onClose, type, detail }: { visible: boolean; onClose: () => void; type: PersonaType; detail: string }) {
  const { d, f } = useI18n();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const view = useRef<any>(null);
  const [busy, setBusy] = useState(false);
  const p = d.features.personaTypes[type];
  const scale = Math.min(1, (width - space(10)) / SIDE);
  const offset = -(SIDE * (1 - scale)) / 2;

  const share = async () => {
    setBusy(true);
    track('persona_share');
    try {
      await shareCaptured(view, f(d.features.personaMessage, { name: p.name, url: shareUrl(utcDate()) }), { width: CAPTURE, height: CAPTURE });
    } catch {
      /* dismissed or capture failed: keep the sheet open */
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={d.features.personaShareTitle} scroll>
      <View
        accessible
        accessibilityLabel={`${d.sharing.previewLabel}: ${p.name}. ${p.line} ${detail}`}
        style={{ width: SIDE * scale, height: SIDE * scale, alignSelf: 'center', overflow: 'hidden', borderRadius: 24 * scale }}>
        <View style={{ width: SIDE, height: SIDE, transform: [{ translateX: offset }, { translateY: offset }, { scale }] }}>
          <PersonaShareCard ref={view} type={type} detail={detail} />
        </View>
      </View>
      <Button
        title={d.sharing.shareImage}
        loading={busy}
        icon={<Ionicons name="share-social-outline" size={18} color={colors.onPrimary} />}
        onPress={share}
        style={{ marginTop: space(4) }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { width: SIDE, height: SIDE, padding: space(6), backgroundColor: dark.bg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    marginTop: space(3),
    paddingTop: space(3),
    borderTopWidth: 1,
    borderTopColor: dark.border,
  },
});
