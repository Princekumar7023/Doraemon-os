import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { TintedCard } from '@/components/ui/TintedCard';
import { formatDay } from '@/features/tasks/logic';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { useMealRange, useWaterRange, useWeights, useWorkouts } from './body-queries';
import { DEFAULT_GOALS } from './logic';
import { Disclaimer, Page } from './parts';
import { lastDays, weeklyReport } from './stats';
import { useTargets } from './useDay';

export function ReportsScreen() {
  const today = useToday();
  const days = lastDays(today, 7);
  const meals = useMealRange(days);
  const water = useWaterRange(days);
  const weights = useWeights();
  const workouts = useWorkouts(days[0]);
  const { kcal, water: waterGoal, macros } = useTargets();
  const queries = [meals, water, weights, workouts];

  if (!meals.data || !water.data || !weights.data || !workouts.data) {
    return (
      <Page>
        {queries.some((query) => query.isError) ? (
          <EmptyState
            mascot="sleepy"
            title="Report load nahi hui."
            action={
              <Button
                testID="health-retry"
                variant="ghost"
                label="Phir try karo"
                onPress={() => queries.forEach((query) => void query.refetch())}
              />
            }
          />
        ) : (
          <Skeleton testID="health-loading" />
        )}
      </Page>
    );
  }

  const report = weeklyReport({
    days,
    meals: meals.data,
    water: water.data,
    weights: weights.data,
    workouts: workouts.data,
    kcalTarget: kcal ?? DEFAULT_GOALS.calorie_goal,
    proteinTarget: macros?.protein ?? null,
    waterGoal: waterGoal ?? DEFAULT_GOALS.water_goal_ml,
  });

  if (report.empty) {
    return (
      <Page>
        <EmptyState mascot="happy" title="Is hafte ka kuch likha nahi." message="Khana, paani ya workout likho, phir report banegi." />
      </Page>
    );
  }

  const lines: [string, string, string][] = [
    [
      'kcal',
      'Roz ki calories (average)',
      report.averageKcal === null ? '—' : `${report.averageKcal} / ${report.kcalTarget} kcal`,
    ],
    ['protein', 'Protein target poora', report.proteinDays === null ? '— (profile bharo)' : `${report.proteinDays} / 7 din`],
    ['water', 'Paani ka goal poora', `${report.waterDays} / 7 din`],
    [
      'weight',
      'Wazan mein badlav',
      report.weightChange === null ? '—' : `${report.weightChange > 0 ? '+' : ''}${report.weightChange} kg`,
    ],
    ['workout', 'Workout', `${report.workoutMinutes} min`],
  ];

  return (
    <Page>
      <TintedCard tone="news" testID="weekly-report" containerStyle={styles.card}>
        <AppText variant="heading" accessibilityRole="header">
          Pichhle 7 din
        </AppText>
        <AppText variant="caption" tone="text2">
          {`${formatDay(days[0])} se ${formatDay(today)} tak · ${report.foodDays} din khana likha`}
        </AppText>
        {lines.map(([key, label, value]) => (
          <View key={key} testID={`report-${key}`} accessible accessibilityLabel={`${label}: ${value}`} style={styles.line}>
            <AppText variant="label" tone="text2" style={styles.label}>
              {label}
            </AppText>
            <AppText variant="strong">{value}</AppText>
          </View>
        ))}
      </TintedCard>
      <Disclaimer />
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space.xl },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space.sm },
  label: { flexGrow: 1 },
});
