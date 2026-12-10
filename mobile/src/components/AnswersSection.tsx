import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { fetchAnswers } from '@/hooks/data';
import { useI18n } from '@/i18n';
import type { Answer, QuestionOption } from '@/lib/types';
import { space } from '@/theme';

import { AnswerItem } from './AnswerItem';
import { Button, Segmented, SectionTitle, Skeleton, StateView, Txt } from './ui';

/** Top 3 pinned + Top/New list with "load more". Rendered inside a parent ScrollView. */
export function AnswersSection({
  questionId,
  options,
  reloadKey = 0,
}: {
  questionId: string;
  options?: QuestionOption[];
  reloadKey?: number;
}) {
  const { d, errorText } = useI18n();
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const [items, setItems] = useState<Answer[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Bumped on every (re)load so stale responses (old sort / old page) are dropped.
  const seq = useRef(0);

  const load = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true);
    setMore(false);
    setError(null);
    try {
      const r = await fetchAnswers(questionId, sort);
      if (id !== seq.current) return;
      setItems(r.answers);
      setCursor(r.cursor ?? null);
    } catch (e) {
      if (id === seq.current) setError(e);
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [questionId, sort]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const loadMore = async () => {
    if (!cursor || more) return;
    const id = seq.current;
    setMore(true);
    try {
      const r = await fetchAnswers(questionId, sort, cursor);
      if (id !== seq.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((a) => a.id));
        return [...prev, ...r.answers.filter((a) => !seen.has(a.id))];
      });
      setCursor(r.cursor ?? null);
    } catch (e) {
      if (id === seq.current) setError(e);
    } finally {
      if (id === seq.current) setMore(false);
    }
  };

  const onBlocked = useCallback((uid: string) => setItems((prev) => prev.filter((a) => a.uid !== uid)), []);
  const pinned = sort === 'top' ? items.filter((a) => a.pinned) : [];
  const rest = sort === 'top' ? items.filter((a) => !a.pinned) : items;

  return (
    <View style={{ gap: space(3) }}>
      {pinned.length ? (
        <View style={{ gap: space(3) }}>
          <SectionTitle>{d.reveal.topAnswers}</SectionTitle>
          {pinned.map((a) => (
            <AnswerItem key={a.id} answer={a} options={options} onBlocked={onBlocked} />
          ))}
        </View>
      ) : null}
      <Segmented
        value={sort}
        onChange={setSort}
        options={[
          { value: 'top', label: d.reveal.top },
          { value: 'new', label: d.reveal.new },
        ]}
      />
      {loading ? (
        <View style={{ gap: space(3) }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} h={96} r={16} />
          ))}
        </View>
      ) : error && !items.length ? (
        <StateView title={errorText(error)} action={d.common.retry} onAction={load} />
      ) : !items.length ? (
        <Txt tone="text3" style={{ textAlign: 'center', paddingVertical: space(6) }}>
          {d.reveal.noAnswers}
        </Txt>
      ) : (
        rest.map((a) => <AnswerItem key={a.id} answer={a} options={options} onBlocked={onBlocked} />)
      )}
      {cursor && !loading ? <Button kind="secondary" title={d.reveal.loadMore} loading={more} onPress={loadMore} /> : null}
    </View>
  );
}
