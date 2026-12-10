import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { memo, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { countryName, flag } from '@/lib/countries';
import type { Answer, QuestionOption } from '@/lib/types';
import { optionColors, radius, space, useTheme } from '@/theme';

import { Sheet, SheetItem } from './Sheet';
import { useToast } from './Toast';
import { Txt } from './ui';

const REASONS = ['spam', 'hate', 'sexual', 'harassment', 'other'] as const;

function AnswerItemBase({
  answer,
  options,
  onBlocked,
}: {
  answer: Answer;
  options?: QuestionOption[];
  onBlocked?: (uid: string) => void;
}) {
  const { colors } = useTheme();
  const { d, f, lang, errorText } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const [likes, setLikes] = useState(answer.likes ?? 0);
  const [liked, setLiked] = useState(!!answer.liked);
  // Keep in sync when the parent refetches (pull-to-refresh, sort switch).
  useEffect(() => {
    setLikes(answer.likes ?? 0);
    setLiked(!!answer.liked);
  }, [answer.likes, answer.liked]);
  const [translated, setTranslated] = useState<string | null>(null);
  const [showTr, setShowTr] = useState(false);
  const [trLoading, setTrLoading] = useState(false);
  const [menu, setMenu] = useState<'none' | 'menu' | 'report'>('none');
  const mine = user?.uid === answer.uid;
  const opt = options?.find((o) => o.id === answer.optionId);

  const toggleLike = async () => {
    if (mine) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const prev = { liked, likes };
    setLiked(!liked);
    setLikes(likes + (liked ? -1 : 1));
    try {
      const r = await api<{ liked: boolean; likes: number }>('/v1/likes', { method: 'POST', body: { answerId: answer.id } });
      setLiked(r.liked);
      setLikes(r.likes);
    } catch (e) {
      setLiked(prev.liked);
      setLikes(prev.likes);
      toast(errorText(e));
    }
  };

  const translate = async () => {
    if (translated) return setShowTr(!showTr);
    setTrLoading(true);
    try {
      const r = await api<{ text: string }>('/v1/translate', { method: 'POST', body: { answerId: answer.id, target: lang } });
      setTranslated(r.text);
      setShowTr(true);
    } catch (e) {
      toast(errorText(e));
    } finally {
      setTrLoading(false);
    }
  };

  const report = async (reason: (typeof REASONS)[number]) => {
    setMenu('none');
    try {
      await api('/v1/reports', { method: 'POST', body: { answerId: answer.id, reason } });
      toast(d.reveal.reported);
    } catch (e) {
      toast(errorText(e));
    }
  };

  const block = () => {
    setMenu('none');
    Alert.alert(d.reveal.block, f(d.reveal.blockConfirm, { name: answer.nickname }), [
      { text: d.common.cancel, style: 'cancel' },
      {
        text: d.reveal.block,
        style: 'destructive',
        onPress: async () => {
          try {
            await api('/v1/blocks', { method: 'POST', body: { uid: answer.uid } });
            toast(f(d.reveal.blocked, { name: answer.nickname }));
            onBlocked?.(answer.uid);
          } catch (e) {
            toast(errorText(e));
          }
        },
      },
    ]);
  };

  const place = [answer.city, countryName(answer.country, lang)].filter(Boolean).join(', ');

  return (
    <Pressable
      onLongPress={mine ? undefined : () => setMenu('menu')}
      accessibilityHint={mine ? undefined : d.reveal.more}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: answer.pinned ? colors.accent + '66' : colors.border }]}>
      <View style={styles.head}>
        <View style={[styles.avatar, { backgroundColor: colors.surface2 }]}>
          <Txt v="h3">{answer.nickname?.[0]?.toUpperCase() ?? '?'}</Txt>
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="h3" numberOfLines={1}>
            {answer.nickname}
          </Txt>
          <Txt v="small" tone="text3" numberOfLines={1}>
            {flag(answer.country)} {place}
          </Txt>
        </View>
        {answer.pinned ? (
          <View style={[styles.pin, { backgroundColor: colors.accent + '22' }]}>
            <Ionicons name="trophy" size={12} color={colors.accent} />
            <Txt v="tiny" tone="accent">
              {d.reveal.pinned}
            </Txt>
          </View>
        ) : null}
        {!mine ? (
          <Pressable hitSlop={10} onPress={() => setMenu('menu')} accessibilityRole="button" accessibilityLabel={d.reveal.more}>
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.text3} />
          </Pressable>
        ) : null}
      </View>

      {opt ? (
        <View style={[styles.opt, { backgroundColor: optionColors[opt.id] + '22' }]}>
          <View style={[styles.dot, { backgroundColor: optionColors[opt.id] }]} />
          <Txt v="small" numberOfLines={1}>
            {opt[lang] || opt.en}
          </Txt>
        </View>
      ) : null}

      {answer.comment ? <Txt style={{ marginTop: space(2) }}>{showTr && translated ? translated : answer.comment}</Txt> : null}

      <View style={styles.actions}>
        <Pressable
          onPress={toggleLike}
          disabled={mine}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${d.reveal.like}, ${likes}`}
          accessibilityState={{ selected: liked, disabled: mine }}
          style={styles.action}>
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={20} color={liked ? colors.danger : colors.text2} />
          <Txt v="small" tone="text2">
            {likes}
          </Txt>
        </Pressable>
        {answer.comment && answer.lang && answer.lang !== lang ? (
          <Pressable onPress={translate} disabled={trLoading} hitSlop={8} accessibilityRole="button" style={styles.action}>
            <Ionicons name="language-outline" size={18} color={colors.primary} />
            <Txt v="small" tone="primary">
              {trLoading ? d.common.loading : showTr ? d.reveal.original : d.reveal.translate}
            </Txt>
          </Pressable>
        ) : null}
      </View>

      <Sheet visible={menu === 'menu'} onClose={() => setMenu('none')}>
        <SheetItem icon="flag-outline" label={d.reveal.report} onPress={() => setMenu('report')} />
        <SheetItem icon="ban-outline" label={d.reveal.block} danger onPress={block} />
      </Sheet>
      <Sheet visible={menu === 'report'} onClose={() => setMenu('none')} title={d.reveal.reportTitle}>
        {REASONS.map((r) => (
          <SheetItem key={r} label={r === 'other' ? d.reveal.otherReason : d.reveal[r]} onPress={() => report(r)} />
        ))}
      </Sheet>
    </Pressable>
  );
}

export const AnswerItem = memo(AnswerItemBase);

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, padding: space(4) },
  head: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    alignSelf: 'flex-start',
    marginTop: space(3),
    paddingHorizontal: space(3),
    paddingVertical: space(1),
    borderRadius: radius.pill,
    maxWidth: '100%',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  actions: { flexDirection: 'row', gap: space(5), marginTop: space(3) },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
});
