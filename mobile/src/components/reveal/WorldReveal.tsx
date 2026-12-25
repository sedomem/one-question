import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';

import { useI18n } from '@/i18n';
import { utcDate } from '@/lib/date';
import { revealKind, verdict } from '@/lib/reveal';
import type { Bucket, OptionId, Question } from '@/lib/types';
import { playReveal, prepareReveal } from '@/services/sound';
import { optionColors, space, useTheme } from '@/theme';

import { ResultBars } from '../ResultBars';
import { Txt } from '../ui';
import { Arrive, FlyingMark, MARK_H, playHaptics, type useStage } from './stage';

/** Verdict for the user plus the world's lanes; carries the reveal when a stage is given. */
export function WorldReveal({
  question,
  bucket,
  myOption,
  reveal,
}: {
  question: Question;
  bucket: Partial<Bucket>;
  myOption: OptionId;
  reveal: ReturnType<typeof useStage>;
}) {
  const { colors } = useTheme();
  const { stage, root, target, onRootLayout } = reveal;
  const { title, body } = useVerdict(question, bucket, myOption);
  const [width, setWidth] = useState(0);
  const [headH, setHeadH] = useState(0);

  return (
    <View
      ref={root}
      collapsable={false}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
        onRootLayout();
      }}
      style={{ gap: space(3) }}>
      <View
        onLayout={(e) => setHeadH(e.nativeEvent.layout.height)}
        style={{ justifyContent: 'center', minHeight: stage ? MARK_H : undefined }}>
        <Arrive stage={stage}>
          <View accessible accessibilityLabel={`${title} ${body}`} style={{ gap: 2 }}>
            <Txt v="title">{title}</Txt>
            {body ? <Txt tone="text2">{body}</Txt> : null}
          </View>
        </Arrive>
      </View>
      <ResultBars options={question.options ?? []} bucket={bucket} myOption={myOption} stage={stage} />
      {stage && width && headH ? (
        <FlyingMark stage={stage} target={target} width={width} headH={headH} color={optionColors[myOption]} ring={colors.text} />
      ) : null}
    </View>
  );
}

export function useVerdict(question: Question, bucket: Partial<Bucket>, myOption: OptionId) {
  const { d, f, lang } = useI18n();
  const today = question.id === utcDate();
  const r = d.result;
  const { key, vars } = verdict(bucket, question.options ?? [], myOption, lang, today);
  const crowd = today ? r.todayTitle : r.pastTitle;
  const text: Record<typeof key, [string, string]> = {
    first: [r.firstTitle, r.firstBody],
    onlyOne: [r.onlyOneTitle, r.onlyOneBody],
    solo: [crowd, r.soloBody],
    some: [crowd, r.someBody],
    all: [crowd, r.allBody],
    majority: [r.majorityTitle, r.majorityBody],
    minority: [r.minorityTitle, r.minorityBody],
    rare: [r.rareTitle, r.rareBody],
    close: [r.closeTitle, r.closeBody],
  };
  return { title: f(text[key][0], vars), body: f(text[key][1], vars) };
}

/**
 * Sound, touch and speech of the landing. Returns `land`, called on the frame the dot arrives.
 * With reduced motion there is no flight, so it runs at once.
 */
export function useLanding(on: boolean, instant: boolean, question: Question, bucket: Partial<Bucket>, myOption?: OptionId) {
  const kind = myOption ? revealKind(bucket, question.options ?? [], myOption) : 'neutral';
  const { title, body } = useVerdict(question, bucket, myOption ?? 'a');
  const land = () => {
    playReveal(kind);
    playHaptics(kind);
    AccessibilityInfo.announceForAccessibility(`${title} ${body}`);
  };
  useEffect(() => {
    if (!on) return;
    if (instant) land();
    else prepareReveal(kind);
    // Once, for the answer that was just given.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return land;
}
