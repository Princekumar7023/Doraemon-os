/** The Health hub: today's figures as tiles, the plan, quick actions and the week. */
import { uuid } from 'expo';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner, Toast } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import {
  ChartBarIcon,
  ChartPieSliceIcon,
  DropIcon,
  FireIcon,
  PlusIcon,
  ScalesIcon,
  TimerIcon,
  type Icon,
} from '@/components/ui/icons';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TintedCard } from '@/components/ui/TintedCard';
import { WeekStrip, type WeekDay } from '@/components/ui/WeekStrip';
import { formatDay } from '@/features/tasks/logic';
import { failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, maxFontScale, motion, semantic, size, space, type Tone } from '@/theme/theme';

import { useMealRange, useWeights, useWorkouts } from './body-queries';
import { DOUBLE_TAP_MS, sumToday } from './logic';
import { Disclaimer, Page } from './parts';
import { ProfileForm } from './ProfileForm';
import { BmiChip } from './ProfileScreen';
import { useAddWater, useMealLogs, useWaterLogs } from './queries';
import { dayOf, lastDays, minutesOn, nutrientTotals, weekDays } from './stats';
import { TipCard } from './TipCard';
import { useTargets } from './useDay';

const NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const QUICK_ML = 250;

export function HealthScreen() {
  const router = useRouter();
  const today = useToday();
  const meals = useMealLogs(today);
  const water = useWaterLogs(today);
  const workouts = useWorkouts(lastDays(today, 7)[0]);
  const weights = useWeights();
  const { goals, profile, plan, kcal, water: waterGoal, macros } = useTargets();
  const week = weekDays(today);
  const weekMeals = useMealRange(week);

  const eaten = meals.data && sumToday(meals.data, (row) => row.calories, today);
  const drunk = water.data && sumToday(water.data, (row) => row.ml, today);
  const protein = meals.data && (meals.data.length ? nutrientTotals(meals.data).protein_g : 0);
  const minutes = workouts.data && minutesOn(workouts.data, [today]);
  const latest = weights.data?.[0]?.kg ?? profile.data?.weight_kg;
  const loggedDays = new Set((weekMeals.data ?? []).map((meal) => dayOf(meal.logged_at)));

  const refetch = () => {
    for (const query of [meals, water, workouts, weights, goals, profile, weekMeals]) void query.refetch();
  };
  const failed = meals.isError || water.isError;

  const days: WeekDay[] = week.map((day, index) => ({
    day,
    name: NAMES[index],
    date: Number(day.slice(8)),
    today: day === today,
    mark: loggedDays.has(day) ? 'done' : undefined,
    label: `${NAMES[index]} ${formatDay(day)}, ${loggedDays.has(day) ? 'khana likha' : 'khana nahi likha'}`,
  }));

  return (
    <Page
      refreshControl={
        <RefreshControl
          refreshing={meals.isRefetching || water.isRefetching}
          onRefresh={refetch}
          colors={[color.gold]}
          progressBackgroundColor={color.raised}
        />
      }>
      <View style={styles.inset}>
        <AppText variant="caption" tone="text2">
          {`${formatDay(today)} · khana, paani, workout aur wazan`}
        </AppText>
      </View>
      {failed && <Banner tone="warning">Refresh nahi hua. Neeche kheench ke dobara try karo.</Banner>}

      <View style={styles.tiles}>
        <HubTile
          testID="health-tile-calories"
          tone="calories"
          icon={FireIcon}
          title="Calories"
          figure={`${eaten ?? '—'} / ${kcal ?? '—'} kcal`}
          onPress={() => router.push('/more/calories')}
        />
        <HubTile
          testID="health-tile-nutrition"
          tone="health"
          icon={ChartPieSliceIcon}
          title="Nutrition"
          figure={`Protein ${protein ?? '—'}${macros ? ` / ${macros.protein}` : ''} g`}
          onPress={() => router.push('/more/nutrition')}
        />
        <HubTile
          testID="health-tile-water"
          tone="water"
          icon={DropIcon}
          title="Paani"
          figure={`${drunk ?? '—'} / ${waterGoal ?? '—'} ml`}
          onPress={() => router.push('/more/water')}
        />
        <HubTile
          testID="health-tile-workout"
          tone="warning"
          icon={TimerIcon}
          title="Workout"
          figure={`Aaj ${minutes ?? '—'} min`}
          onPress={() => router.push('/more/workout')}
        />
        <HubTile
          testID="health-tile-weight"
          tone="habits"
          icon={ScalesIcon}
          title="Weight"
          figure={latest === undefined ? '— kg' : `${latest} kg`}
          onPress={() => router.push('/more/weight')}
        />
        <HubTile
          testID="health-tile-reports"
          tone="news"
          icon={ChartBarIcon}
          title="Reports"
          figure="Pichhle 7 din"
          onPress={() => router.push('/more/health-reports')}
        />
      </View>

      {profile.data && plan && (
        <TintedCard
          tone="health"
          testID="health-plan"
          accessibilityLabel={`Your Plan: ${kcal} kcal, BMI ${plan.bmi}. Profile kholo`}
          onPress={() => router.push('/more/health-profile')}
          containerStyle={styles.card}>
          <SectionHeader title="Your Plan" action={<BmiChip plan={plan} />} />
          <AppText variant="amount" tone="coral">{`${kcal ?? '—'} kcal roz`}</AppText>
          {macros && (
            <AppText variant="label">{`Protein ${macros.protein} g · Carbs ${macros.carbs} g · Fat ${macros.fat} g`}</AppText>
          )}
        </TintedCard>
      )}

      <QuickActions drunkKnown={drunk !== undefined} />

      {profile.data === null && (
        <TintedCard tone="health" testID="health-setup" containerStyle={styles.card}>
          <SectionHeader title="Apna plan banao" />
          <AppText variant="label" tone="text2">
            Kuch sawaal, phir calories, protein aur paani ka andaaza.
          </AppText>
          <ProfileForm profile={null} onSaved={() => router.push('/more/health-profile')} />
        </TintedCard>
      )}

      <View style={styles.inset}>
        <SectionHeader title="Is hafte" />
        <WeekStrip testID="health-week" days={days} />
      </View>
      <TipCard />
      <Disclaimer />
    </Page>
  );
}

type HubTileProps = {
  testID: string;
  tone: Tone;
  icon: Icon;
  title: string;
  figure: string;
  onPress: () => void;
};

function HubTile({ testID, tone, icon: IconShape, title, figure, onPress }: HubTileProps) {
  const { fontScale } = useWindowDimensions();
  const basis = size.tileMin * Math.min(maxFontScale.chart, Math.max(1, fontScale));
  return (
    <TintedCard
      tone={tone}
      testID={testID}
      accessibilityLabel={`${title}: ${figure}`}
      onPress={onPress}
      containerStyle={[styles.tileSeat, { flexBasis: basis }]}
      style={styles.tile}>
      <IconShape size={size.icon} color={semantic[tone]} />
      <AppText variant="strong">{title}</AppText>
      <AppText variant="caption" tone="text2">
        {figure}
      </AppText>
    </TintedCard>
  );
}

/** One tap each: a glass of water, or the screen where the rest is typed. */
function QuickActions({ drunkKnown }: { drunkKnown: boolean }) {
  const router = useRouter();
  const add = useAddWater();
  const [saved, setSaved] = useState(false);
  // One id until it has been saved, so that trying again cannot add a second glass.
  const id = useRef<string | null>(null);
  const tapped = useRef(0);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), motion.toastMs);
    return () => clearTimeout(timer);
  }, [saved]);

  const drink = () => {
    const at = Date.now();
    if (add.isPending || at - tapped.current < DOUBLE_TAP_MS) return;
    tapped.current = at;
    id.current ??= uuid.v4();
    setSaved(false);
    add.mutate(
      { id: id.current, ml: QUICK_ML },
      {
        onSuccess: () => {
          id.current = null;
          setSaved(true);
        },
      },
    );
  };

  return (
    <View style={styles.actions}>
      <View style={styles.buttons}>
        <Button
          testID="health-quick-water"
          variant="ghost"
          icon={DropIcon}
          label={`+${QUICK_ML} ml`}
          accessibilityLabel={`Add ${QUICK_ML} ml water`}
          disabled={add.isPending || !drunkKnown}
          onPress={drink}
          style={styles.quick}
        />
        <Button
          testID="health-quick-weight"
          variant="ghost"
          icon={PlusIcon}
          label="Wazan"
          accessibilityLabel="Add weight"
          onPress={() => router.push('/more/weight')}
          style={styles.quick}
        />
        <Button
          testID="health-quick-workout"
          variant="ghost"
          icon={PlusIcon}
          label="Workout"
          accessibilityLabel="Log workout"
          onPress={() => router.push('/more/workout')}
          style={styles.quick}
        />
      </View>
      {add.isError && (
        <Banner testID="water-error">
          {failureText(
            add.error,
            'Paani save nahi hua.',
            'Paani save nahi hua. Internet check karke dobara dabao.',
          )}
        </Banner>
      )}
      {saved && (
        <View style={styles.inset}>
          <Toast>{`${QUICK_ML} ml save ho gaya`}</Toast>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  inset: { paddingHorizontal: space.xl, gap: space.sm },
  card: { marginHorizontal: space.xl },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.xl },
  tileSeat: { flexGrow: 1 },
  tile: { flexGrow: 1, padding: space.md, gap: space.xs },
  actions: { gap: space.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.xl },
  quick: { flexGrow: 1 },
});
