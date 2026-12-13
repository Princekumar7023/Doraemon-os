/** One habit: its month as a heatmap, its figures and its milestones. Shown over the list. */
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import { Glow } from '@/components/ui/Glow';
import { IconButton } from '@/components/ui/IconButton';
import { ArrowLeftIcon, CaretLeftIcon, CaretRightIcon, FlameIcon } from '@/components/ui/icons';
import { Ring } from '@/features/home/charts';
import { ringShare } from '@/features/home/logic';
import { formatTime } from '@/features/tasks/logic';
import { todayIST } from '@/lib/dates';
import { color, maxFontScale, radius, size, space, stroke, tile } from '@/theme/theme';

import { habitIcon } from './icons';
import { inLongRun, MILESTONES, monthProgress, monthWeeks, shiftMonth, type HabitStats } from './logic';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const monthName = (month: string) => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

type Props = {
  stats: HabitStats;
  today: string;
  onBack: () => void;
  onEdit: () => void;
  onArchive: () => void;
};

export function HabitDetail({ stats, today, onBack, onEdit, onArchive }: Props) {
  const insets = useSafeAreaInsets();
  const [month, setMonth] = useState(today.slice(0, 7));
  const { habit, days, best, total, streak } = stats;
  const ticked = new Set(days);
  const started = todayIST(new Date(habit.created_at));
  const progress = monthProgress(days, month, today, started);
  const IconShape = habitIcon(habit.icon);
  const first = [...days, started].sort()[0].slice(0, 7);

  return (
    <ScrollView
      testID="habit-detail"
      contentContainerStyle={[styles.body, { paddingBottom: space.xl + insets.bottom }]}>
      <View style={styles.head}>
        <IconButton testID="habit-back" icon={ArrowLeftIcon} label="Back" onPress={onBack} />
        <View style={styles.iconTile}>
          <IconShape size={size.icon} color={color.purple} />
        </View>
        <AppText variant="heading" accessibilityRole="header" style={styles.fill}>
          {habit.name}
        </AppText>
      </View>

      <View style={styles.figures}>
        <Ring
          testID="month-ring"
          share={ringShare(progress.done, progress.possible)}
          tone="purple"
          diameter={size.ring.large}
          thickness={size.ringStroke.large}
          label={`${monthName(month)}: ${progress.possible} mein se ${progress.done} din`}>
          <AppText variant="amount" tone="purple" maxFontSizeMultiplier={maxFontScale.chart}>
            {`${progress.done}/${progress.possible}`}
          </AppText>
          <AppText variant="caption" tone="text2" maxFontSizeMultiplier={maxFontScale.chart}>
            din
          </AppText>
        </Ring>
        <Figure label="Abhi ka streak" value={streak} testID="habit-streak" />
        <Figure label="Best streak" value={best} testID="habit-best" />
        <Figure label="Total ticks" value={total} testID="habit-total" />
      </View>

      <View style={styles.monthBar}>
        <IconButton
          testID="month-back"
          icon={CaretLeftIcon}
          label="Pichhla mahina"
          disabled={month <= first}
          onPress={() => setMonth(shiftMonth(month, -1))}
        />
        <AppText variant="strong" style={styles.monthName}>
          {monthName(month)}
        </AppText>
        <IconButton
          testID="month-next"
          icon={CaretRightIcon}
          label="Agla mahina"
          disabled={month >= today.slice(0, 7)}
          onPress={() => setMonth(shiftMonth(month, 1))}
        />
      </View>
      <View testID="heatmap" style={styles.calendar}>
        <View style={styles.week}>
          {WEEKDAYS.map((name, index) => (
            <View key={index} style={styles.cell}>
              <AppText variant="caption" tone="text2" maxFontSizeMultiplier={maxFontScale.tab}>
                {name}
              </AppText>
            </View>
          ))}
        </View>
        {monthWeeks(month).map((week, row) => (
          <View key={row} style={styles.week}>
            {week.map((day, column) => {
              if (!day) return <View key={column} style={styles.cell} />;
              const done = ticked.has(day);
              const fill = !done ? 'open' : inLongRun(ticked, day) ? 'strong' : 'done';
              return (
                <View
                  key={day}
                  testID={`day-${day}`}
                  accessible
                  accessibilityLabel={`${Number(day.slice(8))} ${monthName(month)}${done ? ', kiya' : ''}`}
                  style={styles.cell}>
                  <View key={fill} style={[styles.day, styles[fill], day === today && styles.today]}>
                    <AppText
                      variant="caption"
                      tone={done ? 'onGold' : day > today ? 'text2' : 'text'}
                      maxFontSizeMultiplier={maxFontScale.tab}>
                      {Number(day.slice(8))}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <AppText variant="heading" accessibilityRole="header">
        Milestones
      </AppText>
      <View style={styles.badges}>
        {MILESTONES.map((length) => {
          const reached = best >= length;
          return (
            <View
              key={length}
              testID={`badge-${length}`}
              accessible
              accessibilityLabel={`${length} din ka badge, ${reached ? 'mil gaya' : 'abhi baaki'}`}
              style={styles.badgeBox}>
              <View style={styles.badgeSeat}>
                {reached && <Glow spread={space.md} />}
                <View key={reached ? 'on' : 'off'} style={[styles.badge, reached ? styles.badgeOn : styles.badgeOff]}>
                  <FlameIcon
                    size={size.icon}
                    color={reached ? color.onGold : color.text2}
                    weight={reached ? 'fill' : 'regular'}
                  />
                </View>
              </View>
              <AppText variant="caption" tone={reached ? 'text' : 'text2'}>
                {`${length} din`}
              </AppText>
            </View>
          );
        })}
      </View>

      {habit.remind_time && (
        <AppText variant="label" tone="text2">{`Reminder: roz ${formatTime(habit.remind_time)}`}</AppText>
      )}
      <Button testID="habit-edit" variant="ghost" label="Edit habit" onPress={onEdit} />
      <Button testID="habit-archive" variant="ghost" label="Archive karo" onPress={onArchive} />
    </ScrollView>
  );
}

function Figure({ label, value, testID }: { label: string; value: number; testID: string }) {
  return (
    <View testID={testID} style={styles.figure}>
      <BigNumber once variant="amount" value={value} format={String} />
      <AppText variant="caption" tone="text2">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { paddingHorizontal: space.xl, paddingTop: space.sm, gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  iconTile: {
    width: size.iconTile,
    height: size.iconTile,
    borderRadius: radius.input,
    backgroundColor: tile.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  figures: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  figure: { alignItems: 'center' },
  monthBar: { flexDirection: 'row', alignItems: 'center' },
  monthName: { flex: 1, textAlign: 'center' },
  calendar: { gap: space.xs },
  week: { flexDirection: 'row', gap: space.xs },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  day: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.input,
    borderWidth: stroke.mark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  open: { borderColor: color.surface, backgroundColor: color.surface },
  done: { borderColor: color.purpleDim, backgroundColor: color.purpleDim },
  strong: { borderColor: color.purple, backgroundColor: color.purple },
  today: { borderColor: color.text },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.md },
  badgeBox: { alignItems: 'center', gap: space.sm },
  badgeSeat: { justifyContent: 'center', alignItems: 'center' },
  badge: {
    width: size.fab,
    height: size.fab,
    borderRadius: radius.pill,
    borderWidth: stroke.mark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeOn: { backgroundColor: color.gold, borderColor: color.gold },
  badgeOff: { backgroundColor: color.surface, borderColor: color.border },
});
