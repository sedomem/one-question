import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { useI18n } from '@/i18n';
import type { OptionId, Question } from '@/lib/types';
import { optionColors, radius, space, useTheme } from '@/theme';

import { OptionCard } from './OptionCard';
import { Button, SectionTitle, Txt } from './ui';

const MAX = 280;

/**
 * Choice questions: tapping an option answers (the screen holds it for a short undo window).
 * A send button appears instead when the tap alone is not enough: open comment box, screen reader, restored choice, failed send.
 */
export function AnswerForm({
  question,
  optionId,
  onPick,
  waiting,
  submitting,
  error,
  confirm,
  restored,
  canComment,
  onComment,
  onSubmit,
}: {
  question: Question;
  optionId?: OptionId;
  /** `auto` false: only select, the send button follows. */
  onPick: (id: OptionId, auto: boolean) => void;
  /** Undo window is running. */
  waiting: boolean;
  submitting: boolean;
  error?: string | null;
  /** Always require the send button (screen reader). */
  confirm: boolean;
  restored: boolean;
  canComment: boolean;
  /** The comment box was opened: a running undo window has to stop. */
  onComment: () => void;
  onSubmit: (v: { optionId?: OptionId; comment?: string }) => void;
}) {
  const { d, lang } = useI18n();
  const { colors } = useTheme();
  const [comment, setComment] = useState('');
  const [open, setOpen] = useState(false);
  const isChoice = question.type === 'choice' && !!question.options?.length;
  const mayComment = isChoice && canComment && question.allowComment;
  const showComment = !isChoice || (mayComment && open);
  const trimmed = comment.trim();
  const valid = isChoice ? !!optionId : trimmed.length > 0;
  const manual = confirm || (mayComment && open);
  const showSend = !isChoice || manual || (!!optionId && !waiting && (restored || !!error)) || (submitting && showComment);

  return (
    <View style={{ gap: space(3) }}>
      {isChoice ? (
        // While sending, taps must not start a second answer.
        <View style={{ gap: space(3) }} pointerEvents={submitting ? 'none' : 'auto'}>
          <SectionTitle>{manual ? d.today.chooseOption : d.flow.tapHint}</SectionTitle>
          {question.options!.map((o) => (
            <View key={o.id} style={{ opacity: optionId && o.id !== optionId && (waiting || submitting) ? 0.45 : 1 }}>
              <OptionCard
                label={o[lang] || o.en}
                letter={o.id.toUpperCase()}
                color={optionColors[o.id]}
                selected={o.id === optionId}
                role={manual ? 'radio' : 'button'}
                hint={manual ? undefined : d.flow.tapA11y}
                onPress={() => onPick(o.id, !manual)}
              />
            </View>
          ))}
          {restored ? (
            <Txt v="small" tone="primary" accessibilityLiveRegion="polite">
              {d.entry.restored}
            </Txt>
          ) : null}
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
            autoFocus={isChoice}
            editable={!submitting}
            maxLength={MAX}
            accessibilityLabel={isChoice ? d.today.commentOptional : d.today.commentPlaceholder}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          />
          <Txt v="tiny" tone={comment.length > MAX - 20 ? 'accent' : 'text3'} style={{ alignSelf: 'flex-end', marginTop: 4 }}>
            {comment.length}/{MAX}
          </Txt>
        </View>
      ) : mayComment ? (
        <Button
          kind="ghost"
          title={d.flow.addComment}
          disabled={submitting}
          icon={<Ionicons name="chatbubble-outline" size={18} color={colors.primary} />}
          onPress={() => {
            setOpen(true);
            onComment();
          }}
        />
      ) : null}

      {error ? (
        <Txt v="small" tone="danger" accessibilityRole="alert">
          {error}
        </Txt>
      ) : null}

      {showSend ? (
        <Button
          title={error && valid ? d.flow.retrySend : d.today.submit}
          disabled={!valid}
          loading={submitting}
          onPress={() => onSubmit({ optionId: isChoice ? optionId : undefined, comment: showComment && trimmed ? trimmed : undefined })}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 96, maxHeight: 180, borderRadius: radius.control, borderWidth: 1, padding: space(3), fontSize: 15, textAlignVertical: 'top' },
});
