import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { useI18n } from '@/i18n';
import type { OptionId, Question } from '@/lib/types';
import { optionColors, radius, space, useTheme } from '@/theme';

import { OptionCard } from './OptionCard';
import { Button, SectionTitle, Txt } from './ui';

const MAX = 280;

export function AnswerForm({
  question,
  submitting,
  error,
  onSubmit,
}: {
  question: Question;
  submitting: boolean;
  error?: string | null;
  onSubmit: (v: { optionId?: OptionId; comment?: string }) => void;
}) {
  const { d, lang } = useI18n();
  const { colors } = useTheme();
  const [optionId, setOptionId] = useState<OptionId>();
  const [comment, setComment] = useState('');
  const isChoice = question.type === 'choice' && !!question.options?.length;
  const showComment = !isChoice || question.allowComment;
  const trimmed = comment.trim();
  const valid = isChoice ? !!optionId : trimmed.length > 0;

  return (
    <View style={{ gap: space(3) }}>
      {isChoice ? (
        <View accessibilityRole="radiogroup" style={{ gap: space(3) }}>
          <SectionTitle>{d.today.chooseOption}</SectionTitle>
          {question.options!.map((o) => {
            return (
              <OptionCard
                key={o.id}
                label={o[lang] || o.en}
                letter={o.id.toUpperCase()}
                color={optionColors[o.id]}
                selected={o.id === optionId}
                onPress={() => setOptionId(o.id)}
              />
            );
          })}
        </View>
      ) : null}

      {showComment ? (
        <View>
          <TextInput
            value={comment}
            onChangeText={(t) => setComment(t.slice(0, MAX))}
            placeholder={isChoice ? d.today.commentOptional : d.today.commentPlaceholder}
            placeholderTextColor={colors.text3}
            multiline
            maxLength={MAX}
            accessibilityLabel={isChoice ? d.today.commentOptional : d.today.commentPlaceholder}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          />
          <Txt v="tiny" tone={comment.length > MAX - 20 ? 'accent' : 'text3'} style={{ alignSelf: 'flex-end', marginTop: 4 }}>
            {comment.length}/{MAX}
          </Txt>
        </View>
      ) : null}

      {error ? (
        <Txt v="small" tone="danger" accessibilityRole="alert">
          {error}
        </Txt>
      ) : null}

      <Button
        title={d.today.submit}
        disabled={!valid}
        loading={submitting}
        onPress={() => onSubmit({ optionId: isChoice ? optionId : undefined, comment: trimmed || undefined })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 96, maxHeight: 180, borderRadius: radius.control, borderWidth: 1, padding: space(3), fontSize: 15, textAlignVertical: 'top' },
});
