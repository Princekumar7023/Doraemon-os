/**
 * The month's spend by category: a donut with every slice listed in words, then a row for every
 * category with its budget. Colour is never the only signal.
 */
import { useWindowDimensions, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { WarningCircleIcon } from '@/components/ui/icons';
import {
  categorySpend,
  percentUsed,
  shares,
  sliceColours,
  type Budget,
  type CategorySpend,
} from '@/features/budgets/logic';
import { limitOf } from '@/features/budgets/queries';
import { Ring } from '@/features/home/charts';
import { ringShare } from '@/features/home/logic';
import { CATEGORIES } from '@/lib/categories';
import { useAmounts } from '@/lib/privacy';
import { chart, color, maxFontScale, radius, size, space, stroke } from '@/theme/theme';

import { categoryIcon } from './categoryIcons';
import { CategoryTrend } from './CategoryTrend';
import { Donut } from './Donut';
import { categoryTrend, lastMonthSpend, monthChange, sixMonths, type Change } from './insights';
import type { Transaction } from './logic';

type Props = {
  rows: Transaction[];
  month: string;
  budgets: Budget[] | undefined;
  today: string;
};

export function CategoriesTab({ rows, month, budgets, today }: Props) {
  const money = useAmounts();
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.min(maxFontScale.chart, Math.max(1, fontScale));
  const diameter = Math.min(size.donut.diameter * scale, width - 2 * space.xl);

  const spending = categorySpend(rows, month);
  const total = spending.reduce((sum, item) => sum + item.amount, 0);
  const percents = shares(spending.map((item) => item.amount));
  const colours = sliceColours(spending.length, chart.palette);
  const colourOf = new Map(spending.map((item, index) => [item.category, colours[index]]));
  const totalShown = money.show(Math.round(total));
  const months = sixMonths(month);

  return (
    <View style={styles.box}>
      {spending.length === 0 ? (
        <AppText tone="text2" style={styles.centre}>
          Is mahine abhi koi kharch nahi.
        </AppText>
      ) : (
        <>
          <View style={styles.donut}>
            <Donut
              slices={spending.map((item, index) => ({
                key: item.category,
                value: item.amount,
                colour: colours[index],
              }))}
              diameter={diameter}
              thickness={size.donut.stroke}
              label="Category ke hisaab se kharch, neeche list mein">
              <AppText
                variant="amount"
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={maxFontScale.display}
                accessibilityLabel={money.spoken(totalShown)}>
                {totalShown}
              </AppText>
            </Donut>
          </View>

          {spending.map((item, index) => {
            const amount = money.show(item.amount);
            return (
              <View
                key={item.category}
                testID={`legend-${item.category}`}
                accessible
                accessibilityLabel={`${item.category}, ${percents[index]}%, ${money.say(item.amount)}`}
                style={styles.legend}>
                <View style={[styles.swatch, { backgroundColor: colours[index] }]} />
                <AppText style={styles.fill}>{item.category}</AppText>
                <AppText variant="label" tone="text2">{`${percents[index]}%`}</AppText>
                <AppText variant="strong">{amount}</AppText>
              </View>
            );
          })}
        </>
      )}

      <AppText variant="heading" accessibilityRole="header" style={styles.heading}>
        Budget ke saath
      </AppText>
      {inOrder(spending, budgets).map((category) => {
        const spent = spending.find((item) => item.category === category)?.amount ?? 0;
        const values = categoryTrend(rows, category, months);
        return (
          <CategoryRow
            key={category}
            category={category}
            spent={spent}
            limit={limitOf(budgets, category)}
            known={budgets !== undefined}
            // The same colour as its slice; a category with no spending has only an empty ring.
            colour={colourOf.get(category) ?? color.text2}
            // A category untouched for six months has no line to draw.
            values={values.some((value) => value > 0) ? values : null}
            change={monthChange(spent, lastMonthSpend(rows, category, month, today))}
          />
        );
      })}
    </View>
  );
}

/** Most spent first, then those with a budget, then the rest, each group in the usual order. */
function inOrder(spending: CategorySpend[], budgets: Budget[] | undefined): string[] {
  const spent = spending.map((item) => item.category);
  const rest = CATEGORIES.expense.filter((category) => !spent.includes(category));
  const budgeted = rest.filter((category) => limitOf(budgets, category) !== undefined);
  return [...spent, ...budgeted, ...rest.filter((category) => !budgeted.includes(category))];
}

type RowProps = {
  category: string;
  spent: number;
  limit: number | undefined;
  known: boolean;
  colour: string;
  values: number[] | null;
  change: Change | null;
};

function CategoryRow({ category, spent, limit, known, colour, values, change }: RowProps) {
  const money = useAmounts();
  const percent = percentUsed(spent, limit);
  const over = limit !== undefined && spent > limit;
  const word = percent === null ? null : over ? 'over' : percent === 100 ? 'Budget poora' : percent >= 80 ? 'Warning' : null;
  const IconShape = categoryIcon(category);

  const amounts = limit === undefined ? money.show(spent) : `${money.show(spent)} / ${money.show(limit)}`;
  const status =
    percent === null
      ? known
        ? 'Budget set nahi'
        : 'Budget load nahi hua'
      : `${percent}% used${word ? ` · ${word}` : ''}`;
  const label =
    `${category}: ${money.say(spent)} kharch, ` +
    (percent === null
      ? status.toLowerCase()
      : `budget ${money.say(limit!)}, ${percent}% used${word ? `, ${word}` : ''}`);

  return (
    <View style={styles.entry}>
      <View testID={`category-row-${category}`} accessible accessibilityLabel={label} style={styles.row}>
        <IconShape size={size.icon} color={colour} />
        <View style={styles.fill}>
          <AppText variant="strong">{category}</AppText>
          <AppText variant="label" tone="text2">
            {amounts}
          </AppText>
          <View style={styles.status}>
            {word && <WarningCircleIcon size={size.iconSmall} color={over ? color.danger : color.gold} weight="fill" />}
            <AppText variant="caption" tone={over ? 'danger' : word ? 'text' : 'text2'} style={styles.shrink}>
              {status}
            </AppText>
          </View>
        </View>
        {percent !== null && (
          <Ring
            testID={`category-ring-${category}`}
            share={ringShare(spent, limit)}
            tone="pink"
            // Over budget turns the ring red; the words say "over" too.
            paint={over ? color.danger : colour}
            diameter={size.ring.small}
            thickness={size.ringStroke.small}
            label={`${category}: ${status}`}
          />
        )}
      </View>
      {values && <CategoryTrend category={category} values={values} change={change} colour={colour} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingHorizontal: space.xl, paddingTop: space.lg, gap: space.sm },
  centre: { textAlign: 'center' },
  donut: { alignItems: 'center', paddingBottom: space.md },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  swatch: { width: size.swatch, height: size.swatch, borderRadius: radius.pill },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  heading: { paddingTop: space.lg },
  entry: {
    gap: space.xs,
    paddingVertical: space.sm,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
