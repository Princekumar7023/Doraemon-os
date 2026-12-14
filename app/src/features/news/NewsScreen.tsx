/** More > News: today's news card on its own. */
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/ui/Screen';
import { TileEnter } from '@/features/home/TileEnter';
import { space } from '@/theme/theme';

import { NewsCard } from './NewsCard';

export function NewsScreen() {
  const insets = useSafeAreaInsets();
  return (
    <Screen topInset={false}>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: space.xl + insets.bottom }]}>
        <TileEnter index={0}>
          <NewsCard />
        </TileEnter>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.xl },
});
