import { Ionicons } from '@expo/vector-icons';
import { type ComponentProps, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { AnimatedGlobe } from '@/components/AnimatedGlobe';
import { Glow } from '@/components/Glow';
import { Button, Txt } from '@/components/ui';
import { useI18n } from '@/i18n';
import { space, useTheme } from '@/theme';

type Icon = ComponentProps<typeof Ionicons>['name'];

export default function Onboarding() {
  const { d } = useI18n();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { completeOnboarding } = useAuth();
  const list = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);

  const slides: { key: string; title: string; body: string; icon?: Icon }[] = [
    { key: '1', title: d.onboarding.s1Title, body: d.onboarding.s1Body },
    { key: '2', title: d.onboarding.s2Title, body: d.onboarding.s2Body, icon: 'eye-outline' },
    { key: '3', title: d.onboarding.s3Title, body: d.onboarding.s3Body, icon: 'flame' },
  ];
  const last = index === slides.length - 1;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        {!last ? (
          <Pressable onPress={completeOnboarding} hitSlop={12} accessibilityRole="button">
            <Txt tone="text2">{d.onboarding.skip}</Txt>
          </Pressable>
        ) : null}
      </View>
      <FlatList
        ref={list}
        data={slides}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.key}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            {item.icon ? (
              <View style={[styles.iconWrap, { backgroundColor: colors.surface2 }]}>
                <Glow color={item.icon === 'flame' ? colors.accent : colors.primary} opacity={0.25} id={`ob-${item.key}`} />
                <Ionicons name={item.icon} size={64} color={item.icon === 'flame' ? colors.accent : colors.primary} />
              </View>
            ) : (
              <AnimatedGlobe size={Math.min(220, width * 0.55)} />
            )}
            <Txt v="hero" style={{ textAlign: 'center', marginTop: space(8) }} accessibilityRole="header">
              {item.title}
            </Txt>
            <Txt tone="text2" style={{ textAlign: 'center', marginTop: space(3), fontSize: 16, lineHeight: 23 }}>
              {item.body}
            </Txt>
          </View>
        )}
      />
      <View style={styles.dots}>
        {slides.map((s, i) => (
          <View key={s.key} style={[styles.dot, { backgroundColor: i === index ? colors.primary : colors.surface2, width: i === index ? 22 : 8 }]} />
        ))}
      </View>
      <View style={{ padding: space(5) }}>
        <Button
          title={last ? d.onboarding.start : d.onboarding.next}
          onPress={() => {
            if (last) return completeOnboarding();
            list.current?.scrollToIndex({ index: index + 1 });
            setIndex(index + 1);
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { height: 44, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: space(5) },
  slide: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(8) },
  iconWrap: { width: 140, height: 140, borderRadius: 70, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { height: 8, borderRadius: 4 },
});
