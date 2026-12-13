import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { PauseIcon, PlayIcon, StopIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Mascot } from '@/components/ui/Mascot';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { Bar, Ring } from '@/features/home/charts';
import { barHeights, lastDays, shortDay, weekday } from '@/features/home/logic';
import { TileEnter } from '@/features/home/TileEnter';
import { useTasks } from '@/features/tasks/queries';
import { failureKind } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, maxFontScale, radius, size, space, tile } from '@/theme/theme';

import { clockText, CUSTOM_MAX, CUSTOM_MIN, customMinutes, minutesByDay, minutesText, PRESETS } from './logic';
import { useFocusSessions } from './queries';
import { useTimer } from './useTimer';

/** As many open tasks as are offered to link. */
const TASKS_OFFERED = 8;

export function FocusScreen() {
  const insets = useSafeAreaInsets();
  return (
    <Screen topInset={false}>
      <ScrollView
        testID="focus-scroll"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.body, { paddingBottom: space.xl + insets.bottom }]}>
        <TileEnter index={0}>
          <TimerCard />
        </TileEnter>
        <TileEnter index={1}>
          <History />
        </TileEnter>
      </ScrollView>
    </Screen>
  );
}

function TimerCard() {
  const { timer, left, waiting, start, pause, resume, stop } = useTimer();
  const tasks = useTasks('all').data;
  const [preset, setPreset] = useState<number | 'custom'>(25);
  const [custom, setCustom] = useState('');
  const [taskId, setTaskId] = useState<string | null>(null);

  if (timer === undefined) return <Skeleton testID="focus-loading" />;

  const chosen = preset === 'custom' ? customMinutes(custom) : preset;
  const minutes = timer?.minutes ?? chosen;
  const share = timer ? left / (timer.minutes * 60_000) : 1;
  const shown = clockText(timer ? left : (chosen ?? 0) * 60_000);
  const running = Boolean(timer && timer.endsAt !== null);
  const open = tasks?.filter((task) => !task.done_at) ?? [];
  const linked = timer ? tasks?.find((task) => task.id === timer.taskId) : undefined;

  const confirmStop = () => {
    Alert.alert('Timer band karein?', 'Yeh session save nahi hoga.', [
      { text: 'Chalne do', style: 'cancel' },
      { text: 'Band karo', style: 'destructive', onPress: stop },
    ]);
  };

  return (
    <View style={styles.card}>
      <Ring
        testID="focus-ring"
        share={share}
        tone="indigo"
        diameter={size.spendRing.diameter}
        thickness={size.spendRing.stroke}
        label={timer ? `${shown} baaki` : `${minutes ?? 0} minute ka timer`}>
        <AppText
          testID="focus-clock"
          variant="hero"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={maxFontScale.chart}>
          {shown}
        </AppText>
        <AppText variant="caption" tone="text2" maxFontSizeMultiplier={maxFontScale.chart}>
          {timer ? (running ? 'focus chal raha hai' : 'ruka hua') : 'tayyar'}
        </AppText>
      </Ring>

      {linked && (
        <AppText variant="strong" numberOfLines={2} style={styles.center}>
          {linked.title}
        </AppText>
      )}

      {timer ? (
        <View style={styles.buttons}>
          {running ? (
            <Button testID="focus-pause" icon={PauseIcon} label="Pause" onPress={pause} style={styles.wide} />
          ) : (
            <Button testID="focus-resume" icon={PlayIcon} label="Phir shuru" onPress={resume} style={styles.wide} />
          )}
          <Button testID="focus-stop" variant="ghost" icon={StopIcon} label="Stop" onPress={confirmStop} />
        </View>
      ) : (
        <>
          <View accessibilityRole="radiogroup" style={styles.chips}>
            {PRESETS.map((value) => (
              <Chip
                key={value}
                testID={`preset-${value}`}
                accessibilityRole="radio"
                label={`${value} min`}
                selected={preset === value}
                onPress={() => setPreset(value)}
              />
            ))}
            <Chip
              testID="preset-custom"
              accessibilityRole="radio"
              label="Custom"
              selected={preset === 'custom'}
              onPress={() => setPreset('custom')}
            />
          </View>
          {preset === 'custom' && (
            <View style={styles.stretch}>
              <Input
                testID="custom-minutes"
                accessibilityLabel="Kitne minute"
                value={custom}
                onChangeText={setCustom}
                keyboardType="number-pad"
                maxLength={3}
                placeholder={`Minute (${CUSTOM_MIN} se ${CUSTOM_MAX})`}
              />
            </View>
          )}
          {open.length > 0 && (
            <View style={styles.stretch}>
              <AppText variant="label" tone="text2">
                Kis kaam par? (optional)
              </AppText>
              <View style={styles.chips}>
                {open.slice(0, TASKS_OFFERED).map((task) => (
                  <Chip
                    key={task.id}
                    testID={`focus-task-${task.id}`}
                    label={task.title.length > 30 ? `${task.title.slice(0, 30)}…` : task.title}
                    selected={taskId === task.id}
                    // A second tap takes the task off again.
                    onPress={() => setTaskId(taskId === task.id ? null : task.id)}
                  />
                ))}
              </View>
            </View>
          )}
          <Button
            testID="focus-start"
            icon={PlayIcon}
            label="Start"
            disabled={chosen === null}
            onPress={() => {
              // A task finished or deleted since it was picked is not linked.
              if (chosen !== null) start(chosen, open.some((task) => task.id === taskId) ? taskId : null);
            }}
            style={styles.stretch}
          />
        </>
      )}

      {waiting > 0 && (
        <AppText testID="focus-waiting" variant="caption" tone="text2" style={styles.center}>
          {`${waiting} session save hona baaki hai. Net ho to apne aap ho jayega.`}
        </AppText>
      )}
    </View>
  );
}

/** Today's total and the last seven days. */
function History() {
  const today = useToday();
  const days = lastDays(today);
  const sessions = useFocusSessions(days[0]);

  if (!sessions.data) {
    if (!sessions.isError) return <Skeleton testID="focus-history-loading" />;
    return (
      <EmptyState
        mascot="sleepy"
        title="Purane sessions load nahi hue."
        message={failureKind(sessions.error) === 'network' ? 'Net nahi hai.' : undefined}
        action={
          <Button testID="focus-retry" variant="ghost" label="Phir try karo" onPress={() => void sessions.refetch()} />
        }
      />
    );
  }

  const minutes = minutesByDay(sessions.data, days);
  const heights = barHeights(minutes, size.spendChart.height, size.spendChart.barMin);
  const total = minutes[minutes.length - 1];
  return (
    <View style={styles.history}>
      <View accessible accessibilityLabel={`Aaj ${total} minute focus`}>
        <AppText variant="label" tone="text2">
          Aaj ka focus
        </AppText>
        <BigNumber once value={total} format={minutesText} tone="indigo" />
      </View>
      <View testID="focus-chart" style={styles.chart}>
        {days.map((day, index) => {
          const isToday = day === today;
          const name = isToday ? 'Aaj' : weekday(day);
          return (
            <View
              key={day}
              accessible
              accessibilityLabel={`${name}, ${shortDay(day)}: ${minutes[index]} minute`}
              style={styles.column}>
              <Bar
                testID={`focus-bar-${day}`}
                height={heights[index]}
                chart={size.spendChart}
                fill={isToday ? color.indigo : color.indigoDim}
                floor={color.indigoDim}
              />
              <AppText
                variant="caption"
                tone={isToday ? 'text' : 'text2'}
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={maxFontScale.tab}>
                {name}
              </AppText>
            </View>
          );
        })}
      </View>
      {sessions.data.length === 0 && (
        <View style={styles.none}>
          <Mascot mood="happy" size={size.mascotCard} />
          <AppText variant="label" tone="text2" style={styles.fill}>
            Pichhle 7 din mein koi session nahi. Pehla 25 minute aaj karo.
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: space.xl, gap: space.md },
  card: {
    backgroundColor: tile.indigo,
    borderRadius: radius.card,
    padding: space.xl,
    gap: space.lg,
    alignItems: 'center',
  },
  history: { backgroundColor: color.surface, borderRadius: radius.card, padding: space.xl, gap: space.md },
  center: { textAlign: 'center' },
  none: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  fill: { flex: 1 },
  stretch: { alignSelf: 'stretch', gap: space.sm },
  buttons: { alignSelf: 'stretch', flexDirection: 'row', gap: space.sm },
  wide: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  chart: { flexDirection: 'row', alignItems: 'flex-end' },
  column: { flex: 1, alignItems: 'center', gap: space.xs },
});
