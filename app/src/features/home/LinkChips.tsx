/** Four ways in, each with its figure: habits, health, learning and suggestions. */
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { BookOpenIcon, FireIcon, FlameIcon, LightbulbIcon } from '@/components/ui/icons';
import { activeStats, daySummary } from '@/features/habits/logic';
import { useHabitLogs, useHabits } from '@/features/habits/queries';
import { DEFAULT_GOALS, sumToday } from '@/features/health/logic';
import { useGoals, useMealLogs } from '@/features/health/queries';
import { useSuggestions } from '@/features/suggestions/queries';
import { space } from '@/theme/theme';

export function LinkChips({ today }: { today: string }) {
  const router = useRouter();
  const habits = useHabits().data;
  const logs = useHabitLogs().data;
  const meals = useMealLogs(today).data;
  const goals = useGoals();
  const open = useSuggestions().data?.length ?? 0;

  const day = habits && logs ? daySummary(activeStats(habits, logs, today)) : null;
  const goal = goals.data?.calorie_goal ?? (goals.isError ? DEFAULT_GOALS.calorie_goal : undefined);
  const eaten = meals && sumToday(meals, (row) => row.calories, today);
  // A chip whose figure is not known yet is still a way in.
  const health = eaten !== undefined && goal !== undefined ? `Health ${eaten}/${goal} kcal` : 'Health';

  return (
    <View style={styles.row}>
      <Chip
        testID="home-chip-habits"
        tone="habits"
        icon={FlameIcon}
        label={day && day.total > 0 ? `Habits ${day.done}/${day.total}` : 'Habits'}
        onPress={() => router.push('/more/habits')}
        containerStyle={styles.chip}
      />
      <Chip
        testID="home-chip-health"
        tone="health"
        icon={FireIcon}
        label={health}
        onPress={() => router.push('/more/health')}
        containerStyle={styles.chip}
      />
      <Chip
        testID="home-chip-learn"
        tone="learn"
        icon={BookOpenIcon}
        label="Learn"
        onPress={() => router.push('/more/learn')}
        containerStyle={styles.chip}
      />
      <Chip
        testID="home-chip-suggestions"
        tone="news"
        icon={LightbulbIcon}
        label="Suggestions"
        badge={open}
        onPress={() => router.push('/more/suggestions')}
        containerStyle={styles.chip}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { flexGrow: 1 },
});
