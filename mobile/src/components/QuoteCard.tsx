import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { shareCaptured, shareText, shareUrl } from '@/hooks/share';
import { useI18n } from '@/i18n';
import type { Lang, Question } from '@/lib/types';
import { dark, radius, space, useTheme } from '@/theme';

import { Logo } from './Logo';
import { CARD_WIDTH } from './ShareCard';
import { Sheet } from './Sheet';
import { Button, Card, Txt } from './ui';

/** Günün Sözü in the given language, or null when missing / not approved / malformed (never throws). */
export function quoteOf(q: Pick<Question, 'quote'> | null | undefined, lang: Lang): string | null {
  const v = q?.quote;
  if (!v || typeof v !== 'object' || v.approved === false) return null;
  const t = v[lang] || v.tr || v.en;
  return typeof t === 'string' && t.trim() ? t.trim() : null;
}

/** Complementary card under the results: quote, One Question signature, share button. Renders nothing without a quote. */
export function QuoteCard({ question }: { question: Question }) {
  const { d, lang, upper } = useI18n();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const text = quoteOf(question, lang);
  if (!text) return null;
  return (
    <Card style={{ gap: space(2) }}>
      <View style={styles.head}>
        <Txt v="tiny" tone="accent" style={{ letterSpacing: 0.8, flex: 1 }}>
          {upper(d.sharing.quoteLabel)}
        </Txt>
        <Pressable
          onPress={() => setOpen(true)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={d.sharing.quoteShare}
          style={styles.icon}>
          <Ionicons name="share-social-outline" size={20} color={colors.primary} />
        </Pressable>
      </View>
      <Txt v="h3" style={{ fontWeight: '600' }}>
        {text}
      </Txt>
      <Txt v="small" tone="text3">
        — {d.sharing.quoteSign}
      </Txt>
      <QuoteShareSheet visible={open} onClose={() => setOpen(false)} questionId={question.id} text={text} />
    </Card>
  );
}

const SIDE = CARD_WIDTH; // 360 dp → captured at 1080×1080 px

/** Square (1:1) branded card, always dark brand styling. Ref = the capturable View. */
const QuoteShareCardView = forwardRef<any, { text: string; link: string }>(function QuoteShareCardView({ text, link }, ref) {
  const { d, upper } = useI18n();
  return (
    <View ref={ref} collapsable={false} style={styles.square}>
      <View style={styles.brand}>
        <Logo size={36} />
        <Txt v="h3" style={{ color: dark.text }}>
          One Question
        </Txt>
      </View>
      <View style={{ flex: 1, justifyContent: 'center', gap: space(3) }}>
        <Txt v="tiny" style={{ color: dark.accent, letterSpacing: 0.8 }}>
          {upper(d.sharing.quoteLabel)}
        </Txt>
        <Txt v="title" numberOfLines={7} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={{ color: dark.text }}>
          {text}
        </Txt>
        <Txt v="small" maxFontSizeMultiplier={1} style={{ color: dark.text2 }}>
          — {d.sharing.quoteSign}
        </Txt>
      </View>
      <Txt v="tiny" numberOfLines={1} maxFontSizeMultiplier={1} style={{ color: dark.primary }}>
        {link}
      </Txt>
    </View>
  );
});

function QuoteShareSheet({ visible, onClose, questionId, text }: { visible: boolean; onClose: () => void; questionId: string; text: string }) {
  const { d, f } = useI18n();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const view = useRef<any>(null);
  const [busy, setBusy] = useState(false);
  const link = shareUrl(questionId);
  const message = `${f(d.sharing.quoteMessage, { quote: text })}\n${d.sharing.cta} ${link}`;
  const scale = Math.min(1, (width - space(10)) / SIDE);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      /* dismissed or capture failed: keep the app running */
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={d.sharing.quoteShareTitle} scroll>
      <View
        accessible
        accessibilityLabel={`${d.sharing.previewLabel}: ${message}`}
        style={{ width: SIDE * scale, height: SIDE * scale, alignSelf: 'center', overflow: 'hidden', borderRadius: 24 * scale }}>
        <View style={{ width: SIDE, height: SIDE, transform: [{ translateX: -(SIDE * (1 - scale)) / 2 }, { translateY: -(SIDE * (1 - scale)) / 2 }, { scale }] }}>
          <QuoteShareCardView ref={view} text={text} link={link} />
        </View>
      </View>
      <View style={{ gap: space(2), marginTop: space(4) }}>
        <Button
          title={d.sharing.shareImage}
          loading={busy}
          icon={<Ionicons name="share-social-outline" size={18} color={colors.onPrimary} />}
          onPress={() => run(() => shareCaptured(view, message, { width: 1080, height: 1080 }))}
        />
        <Button kind="ghost" title={d.sharing.shareLink} disabled={busy} onPress={() => run(() => shareText(message))} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  icon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  square: { width: SIDE, height: SIDE, padding: space(6), backgroundColor: dark.bg, borderRadius: 24, gap: space(3) },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
});
