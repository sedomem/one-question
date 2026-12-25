import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { BannerAdView } from '@/components/BannerAdView';
import { SuggestedBy } from '@/components/QuestionCard';
import { SignInGate } from '@/components/SignInGate';
import { Skeleton, StateView, Txt } from '@/components/ui';
import { fetchArchivePage } from '@/hooks/data';
import { useI18n } from '@/i18n';
import { formatDay } from '@/lib/date';
import type { Question } from '@/lib/types';
import { radius, space, useTheme } from '@/theme';

export default function ArchiveScreen() {
  const { user } = useAuth();
  if (!user) return <SignInGate />;
  return <Archive />;
}

function Archive() {
  const { d, lang, loc, errorText } = useI18n();
  const { colors } = useTheme();
  const [items, setItems] = useState<Question[]>([]);
  const [last, setLast] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async (mode: 'load' | 'refresh') => {
    mode === 'load' ? setLoading(true) : setRefreshing(true);
    try {
      const r = await fetchArchivePage();
      setItems(r.items);
      setLast(r.last);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load('load');
  }, [load]);

  const loadMore = async () => {
    if (!last || more) return;
    setMore(true);
    try {
      const r = await fetchArchivePage(last);
      setItems((p) => [...p, ...r.items.filter((x) => !p.some((y) => y.id === x.id))]);
      setLast(r.last);
    } catch {
      /* keep current list */
    } finally {
      setMore(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Txt v="title" accessibilityRole="header" style={{ padding: space(4), paddingBottom: space(2) }}>
        {d.archive.title}
      </Txt>
      {loading ? (
        <View style={{ padding: space(4), gap: space(3) }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} h={76} r={16} />
          ))}
        </View>
      ) : error && !items.length ? (
        <StateView title={errorText(error)} action={d.common.retry} onAction={() => load('load')} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(q) => q.id}
          contentContainerStyle={{ padding: space(4), gap: space(3) }}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load('refresh')} tintColor={colors.primary} />}
          ListEmptyComponent={<StateView title={d.archive.empty} />}
          ListFooterComponent={
            more ? (
              <Skeleton h={76} r={16} />
            ) : items.length && !last ? (
              <Txt v="small" tone="text3" style={{ textAlign: 'center', margin: space(4) }}>
                {d.archive.end}
              </Txt>
            ) : undefined
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/question/[id]', params: { id: item.id } })}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space(3),
                padding: space(4),
                borderRadius: radius.card,
                backgroundColor: pressed ? colors.surface2 : colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
              })}>
              <View style={{ flex: 1, gap: 4 }}>
                <Txt v="tiny" tone="primary">
                  {formatDay(item.id, lang)}
                </Txt>
                <Txt v="h3" numberOfLines={2}>
                  {loc(item.text)}
                </Txt>
                <SuggestedBy question={item} />
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.text3} />
            </Pressable>
          )}
        />
      )}
      <BannerAdView />
    </SafeAreaView>
  );
}
