import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { WeekStrip, type WeekDay } from '@/components/ui/WeekStrip';
import { BriefingCard } from '@/features/daily/BriefingCard';
import { LearnCard } from '@/features/daily/LearnCard';
import { checkMail } from '@/features/google/GoogleSync';
import { NewsCard } from '@/features/news/NewsCard';
import { QuickCapture } from '@/features/notes/QuickCapture';
import { formatDay, isDueToday } from '@/features/tasks/logic';
import { useTasks } from '@/features/tasks/queries';
import { useClock, useToday } from '@/lib/useToday';
import { dayPartIST } from '@/theme/dayPart';
import { color, size, space } from '@/theme/theme';

import { BillChip } from './BillChip';
import { HomeHeader } from './HomeHeader';
import { LinkChips } from './LinkChips';
import { greeting, longDate, weekday, weekDays } from './logic';
import { QuickActions } from './QuickActions';
import { StatRow } from './StatRow';
import { TasksCard } from './TasksCard';
import { TileEnter } from './TileEnter';

/** What pulling down reloads. */
const SHOWN = ['tasks', 'transactions', 'budgets', 'water_logs', 'meal_logs', 'user_settings', 'habits', 'habit_logs', 'bills', 'accounts', 'suggestions'];
/** How many headlines Home shows; the rest are under More > News. */
const HEADLINES = 3;

const readDayPart = () => dayPartIST();

export function HomeScreen() {
  const today = useToday();
  const part = useClock(readDayPart);
  const client = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  // The day picked in the week strip; null is today, also after midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const tasks = useTasks('all').data;
  // One robot on a screen: the briefing has it when it cannot load.
  const [briefingRobot, setBriefingRobot] = useState(false);
  // Then the news card, when it cannot load.
  const [newsRobot, setNewsRobot] = useState(false);

  const week = weekDays(today);
  const day = picked !== null && week.includes(picked) ? picked : today;
  const days: WeekDay[] = week.map((one) => {
    const open = tasks?.some((task) => task.done_at === null && isDueToday(task, one)) ?? false;
    return {
      day: one,
      name: weekday(one),
      date: Number(one.slice(8)),
      today: one === today,
      selected: one === day,
      mark: open ? 'dot' : undefined,
      label: `${weekday(one)} ${formatDay(one)}${open ? ', kaam baaki' : ''}`,
    };
  });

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
        <HomeHeader title={greeting(part)} date={longDate(today)} />
        {/* Reaches a little past the page's padding, so that seven days stay a finger wide. */}
        <View style={styles.week}>
          <WeekStrip testID="home-week" days={days} onPick={(one) => setPicked(one === today ? null : one)} />
        </View>
        <TileEnter index={0}>
          <BriefingCard today={today} onRobot={setBriefingRobot} />
        </TileEnter>
        <TileEnter index={1}>
          <StatRow today={today} />
        </TileEnter>
        <TileEnter index={2}>
          <LinkChips today={today} />
        </TileEnter>
        <TileEnter index={3}>
          <TasksCard today={today} day={day} robot={!briefingRobot && !newsRobot} />
        </TileEnter>
        <BillChip today={today} />
        <TileEnter index={4}>
          <NewsCard limit={HEADLINES} robot={!briefingRobot} onRobot={setNewsRobot} />
        </TileEnter>
        <TileEnter index={5}>
          <LearnCard />
        </TileEnter>
        <TileEnter index={6}>
          <QuickActions onNote={() => setNoteOpen(true)} />
        </TileEnter>
      </ScrollView>
      <QuickCapture open={noteOpen} onClose={() => setNoteOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    // The last card can be scrolled clear of the "+".
    paddingBottom: size.fabClearance,
    gap: space.md,
  },
  week: { marginHorizontal: -space.xs },
});
