import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { BriefingCard } from '@/features/daily/BriefingCard';
import { LearnCard } from '@/features/daily/LearnCard';
import { checkMail } from '@/features/google/GoogleSync';
import { useHabits } from '@/features/habits/queries';
import { NewsCard } from '@/features/news/NewsCard';
import { QuickCapture } from '@/features/notes/QuickCapture';
import { useClock, useToday } from '@/lib/useToday';
import { dayPartIST } from '@/theme/dayPart';
import { color, size, space } from '@/theme/theme';

import {
  HabitsCard,
  NotesCard,
  SuggestionsCard,
  TodaySpendCard,
  TodayTasksCard,
  WaterCaloriesCard,
} from './cards';
import { greeting, longDate } from './logic';
import { TileEnter } from './TileEnter';

/** What pulling down reloads. */
const SHOWN = ['tasks', 'transactions', 'budgets', 'water_logs', 'meal_logs', 'user_settings', 'notes', 'habits', 'habit_logs', 'bills', 'accounts', 'suggestions'];

const readDayPart = () => dayPartIST();

export function HomeScreen() {
  const today = useToday();
  const part = useClock(readDayPart);
  const client = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  // One robot on a screen: the briefing has it when it cannot load.
  const [briefingRobot, setBriefingRobot] = useState(false);
  // Then the news card, when it cannot load.
  const [newsRobot, setNewsRobot] = useState(false);
  // Else the habits card, while there is no habit yet; else the tasks card.
  const habits = useHabits().data;
  const habitsRobot = habits !== undefined && !habits.some((habit) => !habit.archived_at);

  const refresh = async () => {
    setRefreshing(true);
    // A failed reload is shown by its own card, so there is nothing to catch here.
    // New mail first (at most once per 30 minutes), so the suggestions reload with it.
    await checkMail();
    await Promise.all(SHOWN.map((key) => client.refetchQueries({ queryKey: [key], type: 'active' })));
    setRefreshing(false);
  };

  return (
    <Screen>
      <ScrollView
        testID="home-scroll"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            colors={[color.gold]}
            progressBackgroundColor={color.raised}
          />
        }>
        <View>
          <AppText variant="title" accessibilityRole="header">
            {greeting(part)}
          </AppText>
          <AppText variant="label" tone="text2">
            {longDate(today)}
          </AppText>
        </View>
        <TileEnter index={0}>
          <BriefingCard today={today} onRobot={setBriefingRobot} />
        </TileEnter>
        <TileEnter index={1}>
          <TodayTasksCard today={today} robot={!briefingRobot && !habitsRobot && !newsRobot} />
        </TileEnter>
        <TileEnter index={2}>
          <SuggestionsCard />
        </TileEnter>
        <TileEnter index={3}>
          <HabitsCard today={today} robot={!briefingRobot && !newsRobot} />
        </TileEnter>
        <TileEnter index={4}>
          <TodaySpendCard today={today} />
        </TileEnter>
        <TileEnter index={5}>
          <WaterCaloriesCard today={today} />
        </TileEnter>
        <TileEnter index={6}>
          <NotesCard />
        </TileEnter>
        <TileEnter index={7}>
          <NewsCard robot={!briefingRobot} onRobot={setNewsRobot} />
        </TileEnter>
        <TileEnter index={8}>
          <LearnCard />
        </TileEnter>
      </ScrollView>
      <QuickCapture />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    // The last tile can be scrolled clear of the "+".
    paddingBottom: size.fabClearance,
    gap: space.md,
  },
});
