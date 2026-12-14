/** More > News: today's five, each category's headlines, and the saved ones. */
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ChipRow } from '@/components/ui/ChipRow';
import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { cardStyle, Problem, problemText, Shimmer } from '@/features/daily/parts';
import { TileEnter } from '@/features/home/TileEnter';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { useBookmarks } from './bookmarks';
import { NewsCard } from './NewsCard';
import { useNews } from './queries';
import { CATEGORY_LOOK, StoryCard } from './StoryCard';
import { CATEGORIES, type Category } from './validators';

type Tab = 'today' | Category | 'saved';

export function NewsScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('today');
  const tabs: { key: Tab; label: string }[] = [
    { key: 'today', label: 'Aaj ki khabar' },
    ...CATEGORIES.map((key) => ({ key, label: CATEGORY_LOOK[key].label })),
    { key: 'saved', label: 'Saved' },
  ];

  return (
    <Screen topInset={false}>
      <ChipRow testID="news-tabs" contentStyle={styles.tabs}>
        {tabs.map(({ key, label }) => (
          <Chip
            key={key}
            testID={`news-tab-${key}`}
            accessibilityRole="tab"
            label={label}
            selected={tab === key}
            onPress={() => setTab(key)}
          />
        ))}
      </ChipRow>
      {/* Keyed, so that each list starts at its top. */}
      <ScrollView key={tab} contentContainerStyle={[styles.body, { paddingBottom: space.xl + insets.bottom }]}>
        {tab === 'today' ? (
          <TileEnter index={0}>
            <NewsCard />
          </TileEnter>
        ) : tab === 'saved' ? (
          <Saved />
        ) : (
          <CategoryNews category={tab} />
        )}
      </ScrollView>
    </Screen>
  );
}

function CategoryNews({ category }: { category: Category }) {
  const today = useToday();
  const { query, refresh } = useNews(today);
  if (!query.data) {
    return query.isError ? (
      <Problem
        testID="news-category"
        error={query.error}
        failed="Khabar load nahi hui."
        robot
        onRetry={() => void query.refetch()}
      />
    ) : (
      <Shimmer testID="news-category-loading" />
    );
  }
  const stories = query.data.feed.filter((story) => story.category === category);
  return (
    <View testID={`news-list-${category}`} style={cardStyle}>
      {stories.length === 0 && <AppText>Is category ki khabar abhi nahi hai. Nayi khabar lao.</AppText>}
      {stories.map((story) => (
        <StoryCard key={story.link} story={story} />
      ))}
      {refresh.isError && !refresh.isPending && (
        <AppText variant="caption" accessibilityLiveRegion="polite">
          {problemText(refresh.error, 'Nayi khabar nahi aayi.')}
        </AppText>
      )}
      <Button
        testID="news-category-refresh"
        variant="ghost"
        label={refresh.isPending ? 'La raha hoon...' : 'Nayi khabar lao'}
        busy={refresh.isPending}
        onPress={() => refresh.mutate()}
      />
    </View>
  );
}

function Saved() {
  const saved = useBookmarks();
  if (saved.length === 0) {
    return (
      <EmptyState mascot="happy" title="Koi saved khabar nahi." message="Kisi khabar par bookmark dabao." />
    );
  }
  return (
    <View testID="news-saved" style={cardStyle}>
      {saved.map((story) => (
        <StoryCard key={story.link} story={story} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: space.xl, paddingVertical: space.sm },
  body: { paddingHorizontal: space.xl },
});
