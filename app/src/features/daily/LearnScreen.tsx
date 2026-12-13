/** More > Learn: today's card on its own. */
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/ui/Screen';
import { TileEnter } from '@/features/home/TileEnter';
import { space } from '@/theme/theme';

import { LearnCard } from './LearnCard';

export function LearnScreen() {
  const insets = useSafeAreaInsets();
  return (
    <Screen topInset={false}>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: space.xl + insets.bottom }]}>
        <TileEnter index={0}>
          <LearnCard />
        </TileEnter>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.xl },
});
