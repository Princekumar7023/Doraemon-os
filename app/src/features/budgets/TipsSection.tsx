/** "AI suggestion": asked for by a tap; a suggested budget goes to a preview, never straight in. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useTransactions } from '@/features/money/queries';
import { AiError, AiOfflineError } from '@/lib/ai';
import { useAmounts } from '@/lib/privacy';
import { useToday } from '@/lib/useToday';
import { color, space, stroke } from '@/theme/theme';

import { budgetName } from './BudgetList';
import type { Budget } from './logic';
import { limitOf, useBudgets } from './queries';
import { hasSpending, tipsInput, useTips, type Tip, type TipsInput } from './tips';

export function TipsSection({ onApply }: { onApply: (tip: Tip) => void }) {
  const money = useAmounts();
  const list = useTransactions();
  const budgets = useBudgets();
  const today = useToday();
  const failed = list.isError && !list.data;

  return (
    <View testID="tips" style={styles.section}>
      <AppText variant="heading" accessibilityRole="header">
        AI suggestion
      </AppText>
      <AppText variant="caption" tone="text2">
        Financial advice nahi hai. AI ko sirf category ke total aur budget jaate hain, note nahi.
      </AppText>
      {money.hidden ? (
        <AppText tone="text2">Amount chhupe hain. Suggestion ke liye pehle amount dikhao.</AppText>
      ) : list.data && budgets.data ? (
        <Suggestions input={tipsInput(list.data, budgets.data, today)} budgets={budgets.data} onApply={onApply} />
      ) : failed || budgets.isError ? (
        <AppText tone="text2">Data load nahi hua, isliye abhi suggestion nahi mil sakta.</AppText>
      ) : (
        <Skeleton testID="tips-loading" />
      )}
    </View>
  );
}

type Props = { input: TipsInput; budgets: Budget[]; onApply: (tip: Tip) => void };

function Suggestions({ input, budgets, onApply }: Props) {
  const money = useAmounts();
  const tips = useTips(input);

  if (!hasSpending(input)) {
    return <AppText tone="text2">Abhi kharch ka data nahi hai. Kuch entry daalo, phir suggestion lo.</AppText>;
  }
  const busy = tips.isFetching;
  return (
    <>
      {tips.data?.length === 0 && <AppText tone="text2">Is baar koi suggestion nahi mila.</AppText>}
      {tips.data?.map((tip, index) => (
        <View key={index} style={styles.tip}>
          <AppText>{tip.text}</AppText>
          {tip.category && tip.limit !== undefined &&
            (limitOf(budgets, tip.category) === tip.limit ? (
              <AppText variant="label" tone="text2">
                Yeh budget laga hua hai.
              </AppText>
            ) : (
              <Button
                testID={`tip-apply-${index}`}
                variant="ghost"
                label={`${budgetName(tip.category)}: ${money.show(tip.limit)} budget dekho`}
                onPress={() => onApply(tip)}
              />
            ))}
        </View>
      ))}
      {tips.error && !busy && (
        <Banner testID="tips-error" flush tone={tips.error instanceof AiOfflineError ? 'offline' : 'warning'}>
          {tips.error instanceof AiError ? tips.error.message : 'Suggestion nahi mila. Phir try karo.'}
        </Banner>
      )}
      <Button
        testID="tips-get"
        variant="ghost"
        label={busy ? 'Soch raha hai…' : tips.data ? 'Naya suggestion lo' : 'Suggestion lo'}
        disabled={busy}
        busy={busy}
        onPress={() => void tips.refetch()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: space.xl, paddingTop: space.xxl, gap: space.sm },
  tip: { gap: space.xs, paddingVertical: space.sm, borderBottomWidth: stroke.divider, borderBottomColor: color.border },
});
