import { RefreshControl, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Donut } from '@/components/ui/Donut';
import { EmptyState } from '@/components/ui/EmptyState';
import { MacroBar } from '@/components/ui/MacroBar';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToday } from '@/lib/useToday';
import { color, size, space } from '@/theme/theme';

import { Disclaimer, Page } from './parts';
import { useMealLogs } from './queries';
import { energySplit, nutrientTotals } from './stats';
import { TipCard } from './TipCard';
import { useTargets } from './useDay';

/** Protein green, carbs amber, fat blue; each is also named and numbered. */
const PARTS = [
  { key: 'protein', label: 'Protein', tone: 'green' },
  { key: 'carbs', label: 'Carbs', tone: 'yellow' },
  { key: 'fat', label: 'Fat', tone: 'blue' },
] as const;

export function NutritionScreen() {
  const today = useToday();
  const meals = useMealLogs(today);
  const { macros } = useTargets();
  const rows = meals.data;

  if (!rows) {
    return (
      <Page>
        {meals.isError ? (
          <EmptyState
            mascot="sleepy"
            title="Entries load nahi hui."
            action={<Button testID="health-retry" variant="ghost" label="Phir try karo" onPress={() => void meals.refetch()} />}
          />
        ) : (
          <Skeleton testID="health-loading" />
        )}
      </Page>
    );
  }

  const totals = nutrientTotals(rows);
  const split = energySplit(rows);
  const eaten = { protein: totals.protein_g, carbs: totals.carbs_g, fat: totals.fat_g };
  const words = split
    ? `Calories ka hissa: protein ${split.protein}%, carbs ${split.carbs}%, fat ${split.fat}%.`
    : null;

  return (
    <Page
      refreshControl={
        <RefreshControl
          refreshing={meals.isRefetching}
          onRefresh={() => void meals.refetch()}
          colors={[color.gold]}
          progressBackgroundColor={color.raised}
        />
      }>
      {split && words ? (
        <View testID="nutrition-split" style={styles.split}>
          <Donut
            slices={PARTS.filter((part) => split[part.key] > 0).map((part) => ({
              key: part.key,
              value: split[part.key],
              colour: color[part.tone],
            }))}
            diameter={size.macroDonut.diameter}
            thickness={size.macroDonut.stroke}
            label={words}>
            <AppText variant="caption" tone="text2">
              kcal ka hissa
            </AppText>
          </Donut>
          <AppText variant="label" style={styles.center}>
            {words}
          </AppText>
        </View>
      ) : (
        <EmptyState
          mascot="happy"
          title={rows.length ? 'In khano ka nutrition pata nahi.' : 'Aaj kuch log nahi hua.'}
          message="Calories screen par khana likho; Estimate se protein, carbs aur fat bhi aate hain."
        />
      )}

      <View style={styles.bars}>
        {PARTS.map((part) => (
          <MacroBar
            key={part.key}
            testID={`macro-${part.key}`}
            label={part.label}
            tone={part.tone}
            eaten={eaten[part.key]}
            target={macros?.[part.key] ?? null}
          />
        ))}
        <MacroBar testID="macro-fibre" label="Fibre" tone="purple" eaten={totals.fibre_g} target={macros?.fibre ?? null} />
        {totals.missing > 0 && (
          <AppText testID="nutrition-missing" variant="caption" tone="text2">
            {`${totals.missing} khano ka protein/carbs/fat pata nahi, woh total mein nahi jude.`}
          </AppText>
        )}
        {!macros && (
          <AppText variant="caption" tone="text2">
            Target ke liye Health mein apna profile bharo.
          </AppText>
        )}
      </View>

      <TipCard />
      <Disclaimer />
    </Page>
  );
}

const styles = StyleSheet.create({
  split: { alignItems: 'center', gap: space.md, paddingHorizontal: space.xl },
  center: { textAlign: 'center' },
  bars: { gap: space.md, paddingHorizontal: space.xl },
});
