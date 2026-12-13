/** Spending over six months, the chosen month marked, and the average per month. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import {
  monthlyAverage,
  monthlyTrend,
  monthLabel,
  shortMonth,
  trendMonths,
  monthOf,
  TREND_MONTHS,
} from '@/features/budgets/logic';
import { Bar } from '@/features/home/charts';
import { barHeights } from '@/features/home/logic';
import { useAmounts } from '@/lib/privacy';
import { color, maxFontScale, size, space } from '@/theme/theme';

import type { Transaction } from './logic';

type Props = { rows: Transaction[]; month: string; today: string };

export function TrendsTab({ rows, month, today }: Props) {
  const money = useAmounts();
  const months = trendMonths(month, monthOf(today));
  const trend = monthlyTrend(rows, months);

  if (trend.every(({ expense }) => expense === 0)) {
    return (
      <View style={styles.box}>
        <AppText tone="text2" style={styles.centre}>
          Pichhle {TREND_MONTHS} mahine mein koi kharch nahi.
        </AppText>
      </View>
    );
  }

  const heights = barHeights(
    trend.map(({ expense }) => expense),
    size.trendChart.height,
    size.trendChart.barMin,
  );
  const average = monthlyAverage(rows, months);
  const chosen = trend.find((item) => item.month === month);
  const chosenText = chosen && `${monthLabel(month)}: ${money.show(chosen.expense)}`;
  const averageText =
    average &&
    `Average ${money.show(average.amount)} / mahina (${average.months} ${average.months === 1 ? 'mahina' : 'mahine'})`;

  return (
    <View style={styles.box}>
      <View style={styles.chart}>
        {trend.map((item, index) => {
          const selected = item.month === month;
          return (
            <View
              key={item.month}
              testID={`trend-bar-${item.month}`}
              accessible
              accessibilityLabel={`${monthLabel(item.month)}${selected ? ', chuna hua' : ''}: ${money.say(item.expense)}`}
              style={styles.column}>
              <Bar
                testID={`trend-fill-${item.month}`}
                height={heights[index]}
                chart={size.trendChart}
                fill={selected ? color.pink : color.pinkDim}
              />
              {/* The chosen month is bolder and underlined, not only brighter. */}
              <AppText
                variant={selected ? 'strong' : 'caption'}
                tone={selected ? 'text' : 'text2'}
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={maxFontScale.tab}
                style={selected && styles.chosen}>
                {shortMonth(item.month)}
              </AppText>
            </View>
          );
        })}
      </View>
      {chosenText && (
        <AppText testID="trend-selected" variant="strong" accessibilityLabel={money.spoken(chosenText)} style={styles.centre}>
          {chosenText}
        </AppText>
      )}
      {averageText && (
        <AppText testID="trend-average" tone="text2" accessibilityLabel={money.spoken(averageText)} style={styles.centre}>
          {averageText}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingHorizontal: space.xl, paddingTop: space.lg, gap: space.sm },
  centre: { textAlign: 'center' },
  chart: { flexDirection: 'row', alignItems: 'flex-end' },
  column: { flex: 1, alignItems: 'center', gap: space.xs },
  chosen: { textDecorationLine: 'underline' },
});
