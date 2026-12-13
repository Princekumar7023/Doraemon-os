/** What a suggested budget would change. Nothing is saved until Confirm. */
import { useRef } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { failureText } from '@/lib/errors';
import { useAmounts } from '@/lib/privacy';
import { space } from '@/theme/theme';

import { budgetName } from './BudgetList';
import { limitOf, useBudgets, useSaveBudget } from './queries';
import type { Tip } from './tips';

export function TipPreview({ tip, onClose }: { tip: Tip; onClose: () => void }) {
  const budgets = useBudgets();
  const save = useSaveBudget();
  const money = useAmounts();
  const busy = useRef(false);
  const category = tip.category!;
  const limit = tip.limit!;
  const current = limitOf(budgets.data, category);
  const before = `Abhi: ${current === undefined ? 'set nahi' : money.show(current)}`;
  const after = `Naya: ${money.show(limit)}`;

  const confirm = () => {
    if (busy.current) return;
    busy.current = true;
    save.mutate(
      { category, monthly_limit: limit },
      {
        onSuccess: onClose,
        onError: () => {
          busy.current = false;
        },
      },
    );
  };

  return (
    <Screen title="AI suggestion">
      <ScrollView contentContainerStyle={styles.content}>
        <AppText>{tip.text}</AppText>
        <AppText variant="heading" accessibilityRole="header">{`${budgetName(category)} ka budget`}</AppText>
        <AppText tone="text2" accessibilityLabel={money.spoken(before)}>
          {before}
        </AppText>
        <AppText variant="strong" accessibilityLabel={money.spoken(after)}>
          {after}
        </AppText>
        {save.error && (
          <Banner testID="tip-error" flush>
            {failureText(save.error, 'Save nahi hua.', 'Save nahi hua. Internet check karke phir try karo.')}
          </Banner>
        )}
        <Button
          testID="tip-confirm"
          label={save.isPending ? 'Saving…' : 'Confirm'}
          disabled={save.isPending}
          busy={save.isPending}
          onPress={confirm}
        />
        <Button testID="tip-cancel" variant="ghost" label="Cancel" onPress={onClose} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.md },
});
