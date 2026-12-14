/**
 * The month as a heatmap of daily spending, Monday first: five strengths of pink, and a tap lists
 * that day. The colour is never the only signal: each day says its amount and level.
 */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Press } from '@/components/ui/Press';
import { monthLabel } from '@/features/budgets/logic';
import { monthWeeks } from '@/features/habits/logic';
import { shortDay } from '@/features/home/logic';
import { useAmounts } from '@/lib/privacy';
import { chart, color, maxFontScale, radius, size, space, stroke } from '@/theme/theme';

import { daySpend, heatLevel, HEAT_STEPS } from './insights';
import type { Transaction } from './logic';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

type Props = {
  rows: Transaction[];
  month: string;
  today: string;
  /** The day whose entries are listed. */
  selected: string | null;
  onSelect: (day: string | null) => void;
  renderEntry: (row: Transaction) => ReactNode;
};

export function SpendCalendar({ rows, month, today, selected, onSelect, renderEntry }: Props) {
  const money = useAmounts();
  const spent = daySpend(rows, month);
  const most = Math.max(0, ...spent.values());
  const chosen = selected?.startsWith(`${month}-`) ? selected : null;
  const entries = chosen ? rows.filter((row) => row.occurred_on === chosen) : [];
  const heading = chosen && `${shortDay(chosen)} · Kharch ${money.show(spent.get(chosen) ?? 0)}`;

  return (
    <View testID="spend-calendar" style={styles.box}>
      <View style={styles.pad}>
        <AppText variant="heading" accessibilityRole="header">
          {`Kharch ka calendar, ${monthLabel(month)}`}
        </AppText>
        <View style={styles.week} importantForAccessibility="no-hide-descendants">
          {WEEKDAYS.map((name) => (
            <AppText
              key={name}
              variant="caption"
              tone="text2"
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={maxFontScale.tab}
              style={styles.head}>
              {name}
            </AppText>
          ))}
        </View>
        {monthWeeks(month).map((week, at) => (
          <View key={at} style={styles.week}>
            {week.map((day, index) => {
              if (!day) return <View key={`blank-${index}`} style={styles.blank} />;
              const amount = spent.get(day) ?? 0;
              const level = heatLevel(amount, most);
              const future = day > today;
              const strong = level >= chart.heatDarkFrom;
              return (
                <Press
                  key={day}
                  testID={`heat-${day}`}
                  disabled={future}
                  accessibilityLabel={
                    `${shortDay(day)}: ${money.say(amount)} kharch` +
                    (level > 0 ? `, level ${level} of ${HEAT_STEPS}` : '')
                  }
                  accessibilityState={{ selected: day === chosen, disabled: future }}
                  onPress={() => onSelect(day === chosen ? null : day)}
                  containerStyle={styles.seat}
                  style={[styles.cell, day === chosen && styles.chosen]}>
                  {level > 0 && (
                    // A view of its own for each level: Android can drop the corners of one that changes.
                    <View
                      key={level}
                      testID={`heat-fill-${day}-${level}`}
                      style={[styles.fill, { opacity: chart.heat[level - 1] }]}
                    />
                  )}
                  <AppText
                    variant="caption"
                    tone={future ? 'text2' : 'text'}
                    maxFontSizeMultiplier={maxFontScale.chart}
                    style={strong && styles.dark}>
                    {Number(day.slice(8))}
                  </AppText>
                </Press>
              );
            })}
          </View>
        ))}
        <View style={styles.legend} accessible accessibilityLabel="Halka rang kam kharch, gehra rang zyada">
          <AppText variant="caption" tone="text2">
            Kam
          </AppText>
          {chart.heat.map((opacity) => (
            <View key={opacity} style={[styles.swatch, { opacity }]} />
          ))}
          <AppText variant="caption" tone="text2">
            Zyada
          </AppText>
        </View>
      </View>

      {chosen && heading && (
        <View testID="day-entries">
          <AppText variant="strong" accessibilityLabel={money.spoken(heading)} style={styles.pad}>
            {heading}
          </AppText>
          {entries.length === 0 ? (
            <AppText tone="text2" style={styles.pad}>
              Is din koi entry nahi.
            </AppText>
          ) : (
            entries.map(renderEntry)
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingTop: space.xl, gap: space.md },
  pad: { paddingHorizontal: space.lg, gap: space.xs },
  week: { flexDirection: 'row', gap: space.xs },
  head: { flex: 1, textAlign: 'center' },
  seat: { flex: 1 },
  blank: { flex: 1 },
  cell: {
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.heat,
    borderWidth: stroke.mark,
    borderColor: color.border,
    overflow: 'hidden',
  },
  chosen: { borderColor: color.text },
  fill: { ...StyleSheet.absoluteFill, backgroundColor: color.pink },
  dark: { color: color.base },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs },
  swatch: { width: size.swatch, height: size.swatch, borderRadius: radius.heat, backgroundColor: color.pink },
});
