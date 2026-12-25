import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, SectionTitle, Txt } from '@/components/ui';
import { useFriendLinks } from '@/hooks/friends';
import { useI18n } from '@/i18n';
import { bestFriend, linkOutcome, recentLabels } from '@/lib/friends';
import type { FriendLink, OptionId, Question } from '@/lib/types';
import { dark, radius, space, useTheme } from '@/theme';

import { SendGuessModal } from './SendGuessModal';

const PREVIEW = 3;

/** "How well do you know me?": send today's question to a friend, then see who guessed right. Works for guests too. */
export function FriendGuessCard({ question, myOption }: { question: Question; myOption: OptionId }) {
  const { d, f, lang } = useI18n();
  const { colors } = useTheme();
  const option = question.type === 'choice' ? question.options?.find((o) => o.id === myOption) : undefined;
  const { links, labels, linkFor } = useFriendLinks(!!option, lang);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  if (!option) return null;

  const best = bestFriend(links, labels);
  const shown = all ? links : links.slice(0, PREVIEW);

  return (
    <Card style={{ gap: space(4), borderColor: colors.primary + '44' }}>
      <View style={styles.head}>
        <View style={styles.faces} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <View style={[styles.face, { backgroundColor: colors.primary }]}>
            <View style={styles.answerDot} />
          </View>
          <View style={[styles.face, styles.faceFront, { backgroundColor: colors.accent, borderColor: colors.surface }]}>
            <Txt v="title" maxFontSizeMultiplier={1} style={{ color: dark.bg }}>
              ?
            </Txt>
          </View>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="h3" accessibilityRole="header">
            {d.features.friendTitle}
          </Txt>
          <Txt v="small" tone="text2">
            {d.features.friendBody}
          </Txt>
        </View>
      </View>
      <Button
        title={d.features.friendCta}
        icon={<Ionicons name="paper-plane-outline" size={18} color={colors.onPrimary} />}
        onPress={() => setOpen(true)}
      />

      {best ? (
        <View accessible style={[styles.best, { backgroundColor: colors.accent + '1F' }]}>
          <Ionicons name="ribbon-outline" size={20} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Txt style={{ fontWeight: '700' }}>{f(d.features.friendBest, { name: best.label })}</Txt>
            <Txt v="small" tone="text2">
              {f(d.features.friendBestDetail, { n: best.guesses, c: best.correct })}
            </Txt>
          </View>
        </View>
      ) : null}

      {links.length ? (
        <View>
          <SectionTitle>{d.features.friendList}</SectionTitle>
          {shown.map((l) => (
            <LinkRow key={l.code} link={l} label={labels[l.code]} />
          ))}
          {links.length > PREVIEW ? (
            <Txt v="small" tone="primary" accessibilityRole="button" onPress={() => setAll((v) => !v)} style={{ paddingVertical: space(3) }}>
              {all ? d.features.friendLess : d.features.friendMore}
            </Txt>
          ) : null}
        </View>
      ) : null}

      <SendGuessModal
        visible={open}
        onClose={() => setOpen(false)}
        question={question}
        optionText={option[lang] || option.en}
        suggestions={recentLabels(links, labels)}
        linkFor={linkFor}
      />
    </Card>
  );
}

function LinkRow({ link, label }: { link: FriendLink; label?: string }) {
  const { d, f } = useI18n();
  const { colors } = useTheme();
  const t = d.features;
  const o = linkOutcome(link);
  const right = o.correct > 0;
  const result =
    o.guesses === 0 ? t.friendWaiting : o.guesses === 1 ? (right ? t.friendRight : t.friendWrong) : f(t.friendRightOf, { n: o.guesses, c: o.correct });
  const same = o.same === 0 ? '' : o.guesses === 1 ? t.friendSame : f(t.friendSameOf, { n: o.same });
  return (
    <View accessible style={[styles.row, { borderTopColor: colors.border }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={{ fontWeight: '700' }} numberOfLines={1}>
          {label ?? t.friendSomeone}
        </Txt>
        {link.questionText ? (
          <Txt v="small" tone="text2" numberOfLines={1}>
            {link.questionText}
          </Txt>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons
            name={o.guesses === 0 ? 'time-outline' : right ? 'checkmark-circle' : 'close-circle-outline'}
            size={16}
            color={right ? colors.success : colors.text3}
          />
          <Txt v="small" tone={o.guesses === 0 ? 'text2' : 'text'} style={{ fontWeight: '700' }}>
            {result}
          </Txt>
        </View>
        {same ? (
          <Txt v="small" tone="text2">
            {same}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  faces: { width: 68, height: 48 },
  face: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  faceFront: { position: 'absolute', right: 0, bottom: 0, borderWidth: 3 },
  answerDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#fff', marginRight: 12 },
  best: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.control },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3), borderTopWidth: StyleSheet.hairlineWidth },
});
