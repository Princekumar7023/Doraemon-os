import { useCallback, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatDay } from '@/features/tasks/logic';
import { failureKind } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, maxFontScale, size, space } from '@/theme/theme';

import { BarChart } from './BarChart';
import { useMealRange } from './body-queries';
import { EditEntry, type Entry } from './EditEntry';
import { percent, sumToday } from './logic';
import { MealEntry } from './MealEntry';
import { confirmDelete, DeleteFailed, Disclaimer, EntryRow, Page } from './parts';
import { useDeleteMeal, useMealLogs } from './queries';
import { lastDays, perDay } from './stats';
import { useTargets } from './useDay';

const TABS = [
  { key: 'today', label: 'Today', days: 1 },
  { key: 'week', label: 'Week', days: 7 },
  { key: 'month', label: 'Month', days: 30 },
] as const;
type Tab = (typeof TABS)[number]['key'];

export function CaloriesScreen() {
  const today = useToday();
  const meals = useMealLogs(today);
  const { goals, kcal: goal } = useTargets();
  const removeMeal = useDeleteMeal();
  const [tab, setTab] = useState<Tab>('today');
  const [editing, setEditing] = useState<Entry | null>(null);
  const closeEdit = useCallback(() => setEditing(null), []);

  const rows = meals.data;
  const entering = useEntering(rows !== undefined);
  const eaten = rows && sumToday(rows, (row) => row.calories, today);
  const known = eaten !== undefined && goal !== undefined;
  const share = known ? percent(eaten, goal) : 0;
  const entries: Entry[] = (rows ?? []).map((row) => ({ ...row, type: 'meal' as const }));

  const refetch = () => {
    void meals.refetch();
    void goals.refetch();
  };

  return (
    <Page
      over={editing && <EditEntry key={editing.id} entry={editing} onClose={closeEdit} />}
      refreshControl={
        <RefreshControl
          refreshing={meals.isRefetching}
          onRefresh={refetch}
          colors={[color.gold]}
          progressBackgroundColor={color.raised}
        />
      }>
      <View testID="meal-summary" style={styles.summary}>
        <ProgressRing
          testID="calorie-ring"
          share={share / 100}
          tone="coral"
          diameter={size.macroDonut.diameter}
          thickness={size.macroDonut.stroke}
          label={known ? `${goal} kcal ke goal mein se ${eaten} kcal khaya` : 'Calories'}>
          <AppText variant="title" tone="coral" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={maxFontScale.chart}>
            {`${eaten ?? '—'} kcal`}
          </AppText>
        </ProgressRing>
        {goal !== undefined && (
          <AppText variant="label" tone="text2">
            {known ? `${goal} kcal ka ${share}%` : `Goal ${goal} kcal`}
          </AppText>
        )}
        {known && (
          <AppText testID="calories-left" variant="strong">
            {eaten > goal ? `Goal se ${eaten - goal} kcal zyada.` : `${goal - eaten} kcal baaki`}
          </AppText>
        )}
        {rows?.some((row) => row.estimated) && (
          <AppText variant="caption" tone="text2">
            Isme AI ka andaaza shamil hai.
          </AppText>
        )}
      </View>

      <View style={styles.tabs}>
        {TABS.map(({ key, label }) => (
          <Chip
            key={key}
            testID={`calories-tab-${key}`}
            accessibilityRole="tab"
            label={label}
            selected={tab === key}
            onPress={() => setTab(key)}
            containerStyle={styles.tab}
          />
        ))}
      </View>
      {tab !== 'today' && (
        <History today={today} days={tab === 'week' ? 7 : 30} goal={goal ?? null} />
      )}

      {/* Kept mounted on the other tabs, so that a half-typed meal is still there. */}
      <View style={tab === 'today' ? styles.today : styles.hidden}>
        <MealEntry />
        {goals.isError && !goals.data && (
          <Banner tone="warning">Goal load nahi hua, abhi default goal dikh raha hai.</Banner>
        )}
        {removeMeal.isError && <DeleteFailed error={removeMeal.error} />}
        {meals.isError && entries.length > 0 && (
          <Banner tone={failureKind(meals.error) === 'network' ? 'offline' : 'warning'}>
            Refresh nahi hua. Neeche kheench ke dobara try karo.
          </Banner>
        )}
        {entries.length > 0 ? (
          <View>
            <AppText variant="label" tone="text2" style={styles.inset}>
              Aaj ka khana
            </AppText>
            {entries.map((entry, index) => (
              <Enter key={entry.id} index={index} entering={entering}>
                <EntryRow
                  entry={entry}
                  onEdit={() => setEditing(entry)}
                  onDelete={() => confirmDelete(entry, () => entry.type === 'meal' && removeMeal.mutate(entry))}
                />
              </Enter>
            ))}
          </View>
        ) : rows ? (
          <EmptyState mascot="happy" title="Aaj kuch log nahi hua." />
        ) : meals.isError ? (
          <EmptyState
            mascot="sleepy"
            title="Entries load nahi hui."
            action={<Button testID="health-retry" variant="ghost" label="Phir try karo" onPress={refetch} />}
          />
        ) : (
          <Skeleton testID="health-loading" />
        )}
      </View>
      <Disclaimer />
    </Page>
  );
}

/** Daily calories over a week or a month, against the target. */
function History({ today, days, goal }: { today: string; days: number; goal: number | null }) {
  const span = lastDays(today, days);
  const meals = useMealRange(span);
  if (!meals.data) {
    return meals.isError ? (
      <Banner tone="warning">History load nahi hui.</Banner>
    ) : (
      <Skeleton testID="calories-history-loading" />
    );
  }
  const values = perDay(meals.data, span, (meal) => meal.calories);
  const logged = values.filter((value) => value > 0);
  const average = logged.length ? Math.round(logged.reduce((sum, value) => sum + value, 0) / logged.length) : null;
  const words =
    average === null
      ? `Pichhle ${days} din mein kuch log nahi hua.`
      : `Roz ka average ${average} kcal (${logged.length} din likhe)${goal === null ? '' : `, goal ${goal}`}.`;

  return (
    <View testID="calories-history" style={styles.inset}>
      <BarChart
        testID="calories-chart"
        values={values}
        target={goal}
        from={formatDay(span[0])}
        to="Aaj"
        label={words}
      />
      <AppText variant="label">{words}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { alignItems: 'center', gap: space.xs, paddingHorizontal: space.xl },
  tabs: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.xl },
  tab: { flex: 1 },
  today: { gap: space.lg },
  hidden: { display: 'none' },
  inset: { paddingHorizontal: space.xl, gap: space.sm },
});
