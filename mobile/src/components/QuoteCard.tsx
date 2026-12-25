import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeInUp } from 'react-native-reanimated';

import { shareCaptured, shareText, shareUrl } from '@/hooks/share';
import { useI18n } from '@/i18n';
import { LAND_AT, TIMING } from '@/lib/reveal';
import type { Lang, Question } from '@/lib/types';
import { track } from '@/services/events';
import { dark, space, useTheme } from '@/theme';

import { Logo } from './Logo';
import { MY_DOT } from './reveal/stage';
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

/** Short lines get the biggest type; the longest (160 characters) still reads as a statement, not as body text. */
const quoteType = (text: string) => (text.length <= 60 ? 'display' : text.length <= 110 ? 'hero' : 'title');

/** After the verdict has settled. Reanimated skips these entrances when the system asks for reduced motion. */
const AFTER = LAND_AT + TIMING.settle;
const ease = Easing.bezier(0.23, 1, 0.32, 1);
const cardIn = FadeIn.delay(LAND_AT).duration(TIMING.settle);
const dotIn = FadeInUp.delay(AFTER).duration(420).easing(ease).withInitialValues({ opacity: 0, transform: [{ translateY: -28 }] });
const lineIn = FadeInDown.delay(AFTER + 160).duration(420).easing(ease).withInitialValues({ opacity: 0, transform: [{ translateY: 10 }] });

/**
 * Closing beat of the results: the line written for this question, opened by the same dot that carried the answer.
 * Sits right after the world result (`afterWorld` of Results). `animate` (read on mount) lets it follow the reveal. Renders nothing without a quote.
 */
export function QuoteCard({ question, animate }: { question: Question; animate?: boolean }) {
  const { d, lang, loc } = useI18n();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const text = quoteOf(question, lang);
  if (!text) return null;
  return (
    <Animated.View entering={animate ? cardIn : undefined}>
      <Card style={{ gap: space(4), paddingVertical: space(6), paddingHorizontal: space(5), backgroundColor: colors.primary + '1C', borderColor: colors.primary + '33' }}>
        <Animated.View entering={animate ? dotIn : undefined} style={[styles.dot, { borderColor: colors.text }]} />
        <Animated.View entering={animate ? lineIn : undefined} style={{ gap: space(4) }}>
          <View accessible accessibilityLabel={`${d.result.quoteLabel}: ${text}`} style={{ gap: space(2) }}>
            <Txt v="small" tone="text2">
              {d.result.quoteLabel}
            </Txt>
            <Txt v={quoteType(text)} maxFontSizeMultiplier={1.35}>
              {text}
            </Txt>
          </View>
          <Button
            kind="secondary"
            title={d.sharing.quoteShareTitle}
            icon={<Ionicons name="share-social-outline" size={18} color={colors.text} />}
            onPress={() => {
              track('share_open');
              setOpen(true);
            }}
          />
        </Animated.View>
        <QuoteShareSheet visible={open} onClose={() => setOpen(false)} questionId={question.id} questionText={loc(question.text)} text={text} />
      </Card>
    </Animated.View>
  );
}

const SIDE = CARD_WIDTH; // 360 dp → captured at 1080×1080 px

/** Square (1:1) branded card, always dark brand styling. No URL on the image (owner request); the link travels in the share text. */
export const QuoteShareCardView = forwardRef<any, { text: string; questionText: string }>(function QuoteShareCardView({ text, questionText }, ref) {
  return (
    <View ref={ref} collapsable={false} style={styles.square}>
      <View style={styles.brand}>
        <Logo size={32} />
        <Txt v="h3" maxFontSizeMultiplier={1} style={{ color: dark.text }}>
          One Question
        </Txt>
      </View>
      <View style={{ flex: 1, justifyContent: 'center', gap: space(3) }}>
        <Txt v="small" numberOfLines={3} maxFontSizeMultiplier={1} style={{ color: dark.text2 }}>
          {questionText}
        </Txt>
        <View style={[styles.dot, { borderColor: dark.text }]} />
        <Txt v={quoteType(text)} numberOfLines={7} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={{ color: dark.text }}>
          {text}
        </Txt>
      </View>
    </View>
  );
});

function QuoteShareSheet({
  visible,
  onClose,
  questionId,
  questionText,
  text,
}: {
  visible: boolean;
  onClose: () => void;
  questionId: string;
  questionText: string;
  text: string;
}) {
  const { d, f } = useI18n();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const view = useRef<any>(null);
  const [busy, setBusy] = useState(false);
  const link = shareUrl(questionId);
  const message = `${questionText}\n${f(d.sharing.quoteMessage, { quote: text })}\n${d.sharing.cta} ${link}`;
  const scale = Math.min(1, (width - space(10)) / SIDE);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      track('share_done');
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
          <QuoteShareCardView ref={view} text={text} questionText={questionText} />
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
  dot: { width: MY_DOT, height: MY_DOT, borderRadius: MY_DOT / 2, borderWidth: 2.5, backgroundColor: dark.accent },
  square: { width: SIDE, height: SIDE, padding: space(6), backgroundColor: dark.bg, borderRadius: 24, gap: space(3) },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
});
