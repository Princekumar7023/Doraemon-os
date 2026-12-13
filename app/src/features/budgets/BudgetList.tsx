/** The budgets on the "Budget aur bachat" screen: the whole month, then each category. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Row } from '@/components/ui/Row';
import { Skeleton } from '@/components/ui/Skeleton';
import { categoryIcon } from '@/features/money/categoryIcons';
import { failureKind, failureText } from '@/lib/errors';
import { useAmounts } from '@/lib/privacy';
import { color, size, space } from '@/theme/theme';

import { BUDGET_CATEGORIES, OVERALL } from './logic';
import { limitOf, useBudgets } from './queries';

export const budgetName = (category: string) => (category === OVERALL ? 'Poora mahina' : category);

export function BudgetList({ onPick }: { onPick: (category: string) => void }) {
  const budgets = useBudgets();
  const money = useAmounts();

  return (
    <View>
      <View style={styles.head}>
        <AppText variant="heading" accessibilityRole="header">
          Mahine ka budget
        </AppText>
        <AppText variant="caption" tone="text2">
          Har mahine yahi limit lagti hai. 80% aur 100% par alert aata hai.
        </AppText>
      </View>

      {budgets.isError && (
        <View style={styles.problem}>
          <Banner testID="budgets-error" flush tone={failureKind(budgets.error) === 'network' ? 'offline' : 'warning'}>
            {failureText(budgets.error, 'Budget load nahi hua.', 'Net nahi hai. Budget load nahi hua.')}
          </Banner>
          <Button testID="budgets-retry" variant="ghost" label="Phir try karo" onPress={() => void budgets.refetch()} />
        </View>
      )}
      {!budgets.data && !budgets.isError && <Skeleton testID="budgets-loading" />}

      {budgets.data &&
        BUDGET_CATEGORIES.map((category) => {
          const IconShape = categoryIcon(category);
          const limit = limitOf(budgets.data, category);
          const value = limit === undefined ? 'Set karo' : money.show(limit);
          return (
            <Row
              key={category}
              testID={`budget-row-${category}`}
              accessibilityLabel={`${budgetName(category)} budget: ${limit === undefined ? 'set nahi' : money.say(limit)}`}
              onPress={() => onPick(category)}>
              <IconShape size={size.icon} color={color.text2} />
              <AppText style={styles.fill}>{budgetName(category)}</AppText>
              <AppText
                variant="strong"
                tone={limit === undefined ? 'text2' : 'text'}
                accessibilityLabel={money.spoken(value)}>
                {value}
              </AppText>
            </Row>
          );
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { paddingHorizontal: space.xl, paddingTop: space.lg, gap: space.xs },
  problem: { padding: space.xl, gap: space.sm },
});
