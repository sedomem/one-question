import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { type CompareType, fetchCompare } from '@/hooks/discover';
import { useAsync } from '@/hooks/useAsync';
import { useI18n } from '@/i18n';
import { isApiError } from '@/lib/api';
import { countryName, flag } from '@/lib/countries';
import type { OptionId, QuestionOption } from '@/lib/types';
import { headCount, isLow, pctText } from '@/lib/votes';
import { optionColors, radius, space, useTheme } from '@/theme';

import { People } from './reveal/People';
import { cityKey } from './Results';
import { Sheet } from './Sheet';
import { Card, SectionTitle, Skeleton, Txt } from './ui';

export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n))}`;

interface Props {
  questionId: string;
  type: Extract<CompareType, 'country' | 'city'>;
  options: QuestionOption[];
  /** country: codes; city: 'CC|City' keys. */
  items: { key: string; total: number }[];
  myCountry?: string;
  myCity?: string;
  /** Suggested second side (e.g. the most different country). */
  suggestedB?: string;
}

export function Compare({ questionId, type, options, items, myCountry, myCity, suggestedB }: Props) {
  const { d, f, lang, errorText } = useI18n();
  const { colors } = useTheme();
  const has = (k: string) => items.some((i) => i.key === k);
  const [a, setA] = useState<string>(() => {
    const mine = type === 'country' ? myCountry?.toUpperCase() : myCountry && myCity ? cityKey(myCountry, myCity) : undefined;
    return mine && has(mine) ? mine : (items[0]?.key ?? '');
  });
  const [b, setB] = useState<string | null>(() => (type === 'country' && suggestedB && suggestedB !== a && has(suggestedB) ? suggestedB : null));
  const [picking, setPicking] = useState<'a' | 'b' | null>(null);
  const [query, setQuery] = useState('');

  const label = (k: string | null) => {
    if (!k) return d.discover.world;
    if (type === 'country') return `${flag(k)} ${countryName(k, lang)}`;
    const i = k.indexOf('|');
    return `${k.slice(i + 1)} (${countryName(k.slice(0, i), lang)})`;
  };

  const res = useAsync(() => fetchCompare({ questionId, type, a, b }), [questionId, type, a, b], !!a);

  const list = useMemo(() => {
    const q = query.trim().toLocaleLowerCase(lang === 'tr' ? 'tr-TR' : 'en-US');
    const other = picking === 'a' ? b : a;
    return items
      .filter((i) => i.key !== other)
      .map((i) => ({ ...i, name: type === 'country' ? countryName(i.key, lang) : label(i.key) }))
      .filter((i) => !q || i.name.toLocaleLowerCase(lang === 'tr' ? 'tr-TR' : 'en-US').includes(q) || i.key.toLowerCase().includes(q))
      .sort((x, y) => x.name.localeCompare(y.name, lang))
      .slice(0, 100);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, query, picking, a, b, lang]);

  const close = () => {
    setPicking(null);
    setQuery('');
  };
  const choose = (k: string | null) => {
    if (picking === 'a' && k) setA(k);
    if (picking === 'b') setB(k);
    close();
  };

  const title = type === 'country' ? d.discover.sCountry : d.discover.sCity;
  const pickTitle = type === 'country' ? d.discover.pickCountry : d.discover.pickCity;
  const notEnough = isApiError(res.error, 'NOT_ENOUGH_DATA');

  const SideButton = ({ side, k }: { side: 'a' | 'b'; k: string | null }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${side === 'a' ? d.discover.sideA : d.discover.sideB}: ${label(k)}. ${pickTitle}`}
      onPress={() => setPicking(side)}
      style={{
        flex: 1,
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space(2),
        paddingHorizontal: space(3),
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface2,
      }}>
      <Txt style={{ flex: 1, fontWeight: '700' }} numberOfLines={2}>
        {label(k)}
      </Txt>
      <Ionicons name="chevron-down" size={16} color={colors.text3} />
    </Pressable>
  );

  const data = res.data;
  return (
    <Card style={{ gap: space(3) }}>
      <SectionTitle>{title}</SectionTitle>
      {!a ? (
        <Txt tone="text2">{d.discover.nothingToCompare}</Txt>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
            <SideButton side="a" k={a} />
            <Txt tone="text3">vs</Txt>
            <SideButton side="b" k={b} />
          </View>
          <Txt v="small" tone="text3">
            {d.discover.compareNote}
          </Txt>
          {res.loading ? (
            <View style={{ gap: space(2) }} accessibilityLabel={d.common.loading}>
              <Skeleton h={44} r={12} />
              <Skeleton h={44} r={12} />
            </View>
          ) : res.error ? (
            <View style={{ gap: space(2) }}>
              <Txt tone="text2">{notEnough ? d.discover.notEnough : errorText(res.error)}</Txt>
              {!notEnough ? (
                <Pressable accessibilityRole="button" onPress={res.reload} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Txt tone="primary" style={{ fontWeight: '700' }}>
                    {d.discover.retry}
                  </Txt>
                </Pressable>
              ) : null}
            </View>
          ) : data ? (
            <View style={{ gap: space(3) }}>
              <Txt v="small" tone="text2">
                {label(a)} · {f(d.discover.votes, { n: data.a.total.toLocaleString() })}
                {'\n'}
                {label(b)} · {f(d.discover.votes, { n: data.b.total.toLocaleString() })}
              </Txt>
              {options.map((o) => {
                const r = data.options.find((x) => x.id === o.id);
                if (!r) return null;
                const say = (p: number, total: number) =>
                  isLow(total) ? f(d.result.people, { n: headCount(p, total) }) : pctText(Math.round(p), lang);
                const small = isLow(data.a.total) || isLow(data.b.total);
                return (
                  <View
                    key={o.id}
                    accessible
                    accessibilityLabel={`${o[lang] || o.en}: ${label(a)} ${say(r.aPct, data.a.total)}, ${label(b)} ${say(r.bPct, data.b.total)}`}
                    style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space(2) }}>
                      <Txt style={{ flex: 1, fontWeight: '700' }}>{o[lang] || o.en}</Txt>
                      {small ? null : (
                        <Txt v="small" tone="text3">
                          {signed(r.diff)}
                        </Txt>
                      )}
                    </View>
                    <Side pct={r.aPct} total={data.a.total} id={o.id} solid />
                    <Side pct={r.bPct} total={data.b.total} id={o.id} />
                  </View>
                );
              })}
            </View>
          ) : null}
        </>
      )}

      <Sheet visible={!!picking} onClose={close} title={pickTitle} scroll>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={d.discover.search}
          placeholderTextColor={colors.text3}
          accessibilityLabel={d.discover.search}
          autoCorrect={false}
          style={{
            minHeight: 44,
            borderRadius: radius.control,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface2,
            color: colors.text,
            paddingHorizontal: space(3),
            marginBottom: space(2),
          }}
        />
        {picking === 'b' ? (
          <PickRow text={`🌍 ${d.discover.world}`} selected={b === null} onPress={() => choose(null)} />
        ) : null}
        {list.map((i) => (
          <PickRow
            key={i.key}
            text={label(i.key)}
            meta={f(d.discover.votes, { n: i.total.toLocaleString() })}
            selected={(picking === 'a' ? a : b) === i.key}
            onPress={() => choose(i.key)}
          />
        ))}
        {!list.length ? <Txt tone="text2">{d.discover.noMatch}</Txt> : null}
      </Sheet>
    </Card>
  );
}

function PickRow({ text, meta, selected, onPress }: { text: string; meta?: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
      <Txt style={{ flex: 1, fontWeight: selected ? '800' : '500' }} numberOfLines={1}>
        {text}
      </Txt>
      {meta ? (
        <Txt v="small" tone="text3">
          {meta}
        </Txt>
      ) : null}
      {selected ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
    </Pressable>
  );
}

/** One side of the comparison: people under LOW_VOTES, a percentage bar from there on. */
function Side({ pct, total, id, solid }: { pct: number; total: number; id: OptionId; solid?: boolean }) {
  const { lang } = useI18n();
  const { colors } = useTheme();
  const color = optionColors[id] + (solid ? '' : '70');
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  if (isLow(total)) {
    const n = headCount(pct, total);
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
        <View style={{ flex: 1 }}>
          <People count={n} color={color} ring={colors.text} />
        </View>
        <Txt v="small" style={{ minWidth: 40, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
          {n}
        </Txt>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
      <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.surface2, overflow: 'hidden' }}>
        <View style={{ width: `${p}%`, height: 10, backgroundColor: color }} />
      </View>
      <Txt v="small" style={{ minWidth: 40, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
        {pctText(p, lang)}
      </Txt>
    </View>
  );
}
