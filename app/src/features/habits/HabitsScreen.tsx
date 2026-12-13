import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { FlameIcon, PlusIcon } from '@/components/ui/icons';
import { Press } from '@/components/ui/Press';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { Ring } from '@/features/home/charts';
import { ringShare } from '@/features/home/logic';
import { TileEnter } from '@/features/home/TileEnter';
import { failureKind, failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, maxFontScale, radius, size, space, stroke, tile } from '@/theme/theme';

import { Celebration } from './Celebration';
import { HabitDetail } from './HabitDetail';
import { HabitForm } from './HabitForm';
import { habitIcon } from './icons';
import { activeStats, daySummary, situationOf, type Habit, type HabitStats } from './logic';
import { pickLine } from './motivation';
import { TickButton, WeekDots } from './parts';
import { useArchiveHabit, useHabitLogs, useHabits } from './queries';
import { useTicking } from './useTicking';

export function HabitsScreen() {
  const today = useToday();
  const insets = useSafeAreaInsets();
  const habits = useHabits();
  const logs = useHabitLogs();
  const archive = useArchiveHabit();
  const ticking = useTicking(today);
  const [openId, setOpenId] = useState<string | null>(null);
  // `habit` is absent for a new one.
  const [form, setForm] = useState<{ habit?: Habit } | null>(null);
  const entering = useEntering(habits.data !== undefined && logs.data !== undefined);

  const stats = habits.data && logs.data ? activeStats(habits.data, logs.data, today) : undefined;
  const open = stats?.find((one) => one.habit.id === openId);
  const archived = habits.data?.filter((habit) => habit.archived_at) ?? [];

  // The Android back button closes a habit before it leaves the screen.
  useFocusEffect(
    useCallback(() => {
      if (!openId) return;
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        setOpenId(null);
        return true;
      });
      return () => listener.remove();
    }, [openId]),
  );

  const retry = () => {
    void habits.refetch();
    void logs.refetch();
  };
  const loadError = habits.error ?? logs.error;
  const writeError = ticking.error ?? archive.error;

  const body = () => {
    if (!stats) {
      return loadError ? (
        <EmptyState
          mascot="sleepy"
          title="Habits load nahi hue."
          message={failureKind(loadError) === 'network' ? 'Net nahi hai.' : undefined}
          action={<Button testID="habits-retry" variant="ghost" label="Phir try karo" onPress={retry} />}
        />
      ) : (
        <Skeleton testID="habits-loading" />
      );
    }
    if (open) {
      return (
        <HabitDetail
          stats={open}
          today={today}
          onBack={() => setOpenId(null)}
          onEdit={() => setForm({ habit: open.habit })}
          onArchive={() => {
            archive.mutate({ id: open.habit.id, archived: true });
            setOpenId(null);
          }}
        />
      );
    }
    return (
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: space.xl + insets.bottom }]}
        refreshControl={
          <RefreshControl
            refreshing={habits.isRefetching || logs.isRefetching}
            onRefresh={retry}
            colors={[color.gold]}
            progressBackgroundColor={color.raised}
          />
        }>
        {stats.length === 0 ? (
          <EmptyState mascot="happy" title="Pehli habit banao." message="Roz ek tick, aur streak badhti jayegi." />
        ) : (
          <>
            <TileEnter index={0}>
              <Hero stats={stats} today={today} burst={ticking.burst} />
            </TileEnter>
            {stats.map((one, index) => (
              <Enter key={one.habit.id} index={index} entering={entering}>
                <HabitRow
                  one={one}
                  onOpen={() => setOpenId(one.habit.id)}
                  onTick={() => ticking.toggle(one, stats)}
                />
              </Enter>
            ))}
          </>
        )}
        <Button testID="add-habit" icon={PlusIcon} label="Nayi habit" onPress={() => setForm({})} />

        {archived.length > 0 && (
          <View style={styles.archived}>
            <AppText variant="label" tone="text2">
              Archived
            </AppText>
            {archived.map((habit) => (
              <View key={habit.id} style={styles.line}>
                <AppText tone="text2" style={styles.fill} numberOfLines={1}>
                  {habit.name}
                </AppText>
                <Button
                  testID={`restore-habit-${habit.id}`}
                  variant="ghost"
                  label="Wapas lao"
                  accessibilityLabel={`${habit.name} wapas lao`}
                  onPress={() => archive.mutate({ id: habit.id, archived: false })}
                />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    );
  };

  return (
    <Screen topInset={false}>
      {writeError && (
        <Banner>
          {failureText(writeError, 'Change save nahi hua.', 'Change save nahi hua. Internet check karo.')}
        </Banner>
      )}
      {stats && loadError && (
        <Banner tone={failureKind(loadError) === 'network' ? 'offline' : 'warning'}>
          Refresh nahi hua. Neeche kheench ke dobara try karo.
        </Banner>
      )}
      {body()}
      {form && <HabitForm habit={form.habit} onClose={() => setForm(null)} />}
    </Screen>
  );
}

function Hero({ stats, today, burst }: { stats: HabitStats[]; today: string; burst: number }) {
  const { total, done, bestCurrent } = daySummary(stats);
  return (
    <View testID="habit-hero" style={styles.hero}>
      <View style={styles.heroTop}>
        <View style={styles.fill} accessible accessibilityLabel={`Sabse lamba chalta streak: ${bestCurrent} din`}>
          <View style={styles.line}>
            <FlameIcon size={size.flame} color={color.gold} weight="fill" />
            <BigNumber value={bestCurrent} format={String} />
          </View>
          <AppText variant="label" tone="text2">
            din ka streak
          </AppText>
        </View>
        <View>
          <Ring
            testID="today-ring"
            share={ringShare(done, total)}
            tone="purple"
            diameter={size.ring.large}
            thickness={size.ringStroke.large}
            label={`Aaj ${total} mein se ${done} habits ho gayi`}>
            <AppText variant="amount" maxFontSizeMultiplier={maxFontScale.chart}>
              {`${done}/${total}`}
            </AppText>
            <AppText variant="caption" tone="text2" maxFontSizeMultiplier={maxFontScale.chart}>
              aaj
            </AppText>
          </Ring>
          <Celebration run={burst} />
        </View>
      </View>
      <AppText testID="motivation">{pickLine(situationOf(stats, today), today)}</AppText>
    </View>
  );
}

function HabitRow({ one, onOpen, onTick }: { one: HabitStats; onOpen: () => void; onTick: () => void }) {
  const { habit, streak, week, doneToday } = one;
  const IconShape = habitIcon(habit.icon);
  return (
    <View style={styles.row}>
      <Press
        testID={`habit-${habit.id}`}
        accessibilityLabel={`${habit.name}, ${streak} din ka streak`}
        onPress={onOpen}
        containerStyle={styles.fill}
        style={styles.line}>
        <View style={styles.iconTile}>
          <IconShape size={size.icon} color={color.purple} />
        </View>
        <View style={styles.words}>
          <AppText variant="strong" numberOfLines={2}>
            {habit.name}
          </AppText>
          <View style={styles.meta}>
            <FlameIcon
              size={size.iconSmall}
              color={streak > 0 ? color.gold : color.text2}
              weight={streak > 0 ? 'fill' : 'regular'}
            />
            <AppText variant="caption" tone="text2">{`${streak} din`}</AppText>
            <WeekDots week={week} />
          </View>
        </View>
      </Press>
      <TickButton testID={`tick-${habit.id}`} done={doneToday} name={habit.name} onPress={onTick} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { padding: space.xl, gap: space.md },
  hero: { backgroundColor: tile.purple, borderRadius: radius.card, padding: space.xl, gap: space.md },
  heroTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.lg },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  words: { flex: 1, gap: space.xs },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
  },
  iconTile: {
    width: size.iconTile,
    height: size.iconTile,
    borderRadius: radius.input,
    backgroundColor: tile.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  archived: { marginTop: space.lg, gap: space.sm },
});
