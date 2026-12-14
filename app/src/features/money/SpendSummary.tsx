/**
 * The top of Money for one month: the big spend ring with the share of the budget used, then
 * income, budget and what is safe to spend each remaining day. Whole rupees.
 */
import { useWindowDimensions, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BigNumber } from '@/components/ui/BigNumber';
import { WarningCircleIcon } from '@/components/ui/icons';
import { TintedCard } from '@/components/ui/TintedCard';
import {
  daysLeft,
  monthLabel,
  monthOf,
  percentUsed,
  safeToSpend,
  type SafeToSpend,
} from '@/features/budgets/logic';
import { Ring } from '@/features/home/charts';
import { ringShare } from '@/features/home/logic';
import { useAmounts } from '@/lib/privacy';
import { color, maxFontScale, size, space, stroke } from '@/theme/theme';

type Props = {
  month: string;
  today: string;
  /** undefined when the entries could not be read. */
  spent: number | undefined;
  income: number | undefined;
  /** The whole-month budget; undefined when there is none. */
  limit: number | undefined;
  /** False when the budgets could not be read, so "no budget" must not be claimed. */
  budgetKnown: boolean;
};

const WORDS: Record<Exclude<SafeToSpend['kind'], 'amount'>, string> = {
  'no-budget': 'Budget set karo',
  over: 'Budget poora',
  ended: 'Mahina khatam',
};

export function SpendSummary({ month, today, spent, income, limit, budgetKnown }: Props) {
  const money = useAmounts();
  const { width, fontScale } = useWindowDimensions();
  // The ring grows with the phone's font size, up to a point, and never past the screen.
  const scale = Math.min(maxFontScale.chart, Math.max(1, fontScale));
  // The card keeps a margin and a padding of its own on each side.
  const diameter = Math.min(size.spendRing.diameter * scale, width - 4 * space.lg - 2 * stroke.divider);

  const whole = (amount: number) => Math.round(amount);
  const show = (amount: number | undefined) => (amount === undefined ? '₹—' : money.show(whole(amount)));
  const say = (amount: number | undefined) => (amount === undefined ? '₹—' : money.say(whole(amount)));

  const percent = spent === undefined ? null : percentUsed(spent, limit);
  const over = spent !== undefined && limit !== undefined && spent > limit;
  const safe = spent === undefined ? null : safeToSpend(limit, spent, daysLeft(month, today));
  const current = month === monthOf(today);

  const ringLabel =
    spent === undefined
      ? 'Kharch load nahi hua'
      : `${current ? 'Is mahine' : `${monthLabel(month)} mein`} ${say(spent)} kharch` +
        (percent === null ? '' : `, budget ka ${percent}% use hua`) +
        (over ? ', over budget' : '');

  const budgetValue = !budgetKnown ? '—' : limit === undefined ? 'Set nahi' : money.show(whole(limit));
  const safeValue = !budgetKnown || !safe ? '—' : safe.kind === 'amount' ? money.show(safe.amount) : WORDS[safe.kind];
  const excess = over ? `Budget se ${money.show(whole(spent - limit))} over` : null;

  return (
    <TintedCard tone="money" containerStyle={styles.card} style={styles.box}>
      <Ring
        testID="spend-ring"
        share={ringShare(spent, limit)}
        tone="pink"
        // Red for over budget; the words below and in the label say the same.
        paint={over ? color.danger : color.pink}
        diameter={diameter}
        thickness={size.spendRing.stroke}
        label={ringLabel}>
        <AppText variant="label" tone="text2" maxFontSizeMultiplier={maxFontScale.chart}>
          Kharch
        </AppText>
        <View testID="total-spent" style={styles.figure}>
          <BigNumber
            variant="title"
            value={spent}
            format={(n) => (Number.isFinite(n) ? money.show(whole(n)) : '₹—')}
            say={(n) => say(Number.isFinite(n) ? n : undefined)}
            tone="pink"
            maxFontSizeMultiplier={maxFontScale.display}
          />
        </View>
        {percent !== null && (
          <AppText
            variant="caption"
            numberOfLines={2}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={maxFontScale.chart}
            style={styles.centre}>
            {`${percent}% of budget used`}
          </AppText>
        )}
      </Ring>

      {excess && (
        <View style={styles.over}>
          <WarningCircleIcon size={size.iconSmall} color={color.danger} weight="fill" />
          <AppText testID="over-budget" variant="label" tone="danger" accessibilityLabel={money.spoken(excess)} style={styles.shrink}>
            {excess}
          </AppText>
        </View>
      )}

      <View style={styles.figures}>
        <Figure testID="total-income" name="Income" value={show(income)} spoken={money.spoken(show(income))} />
        <Figure testID="figure-budget" name="Budget" value={budgetValue} spoken={money.spoken(budgetValue)} />
        <Figure testID="figure-safe" name="Safe to spend ₹/din" value={safeValue} spoken={money.spoken(safeValue)} />
      </View>

      {!current && limit !== undefined && (
        <AppText variant="caption" tone="text2" style={styles.centre}>
          Purana mahina bhi aaj ke budget se naapa gaya hai.
        </AppText>
      )}
    </TintedCard>
  );
}

type FigureProps = { testID: string; name: string; value: string; spoken: string | undefined };

function Figure({ testID, name, value, spoken }: FigureProps) {
  return (
    <View testID={testID} style={styles.cell}>
      <AppText variant="caption" tone="text2" style={styles.centre}>
        {name}
      </AppText>
      <AppText variant="strong" accessibilityLabel={spoken} style={styles.centre}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space.lg },
  box: { alignItems: 'center', gap: space.md },
  figure: { alignSelf: 'stretch', alignItems: 'center' },
  centre: { textAlign: 'center' },
  shrink: { flexShrink: 1 },
  over: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  // Three side by side, going under one another when the text is large.
  figures: { alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cell: { flexGrow: 1, flexBasis: '28%', alignItems: 'center' },
});
