/** The nearest bill, if there is one. */
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { ReceiptIcon } from '@/components/ui/icons';
import { TintedCard } from '@/components/ui/TintedCard';
import { sortBills, whenWords } from '@/features/bills/logic';
import { useBills } from '@/features/bills/queries';
import { semantic, size, space } from '@/theme/theme';

export function BillChip({ today }: { today: string }) {
  const router = useRouter();
  // An extra: nothing is shown while the bills are unknown.
  const bills = useBills().data;
  const bill = bills && sortBills(bills)[0];
  if (!bill) return null;
  const next = `${bill.name} · ${whenWords(bill.due_on, today)}`;

  return (
    <TintedCard
      tone="money"
      testID="home-next-bill"
      accessibilityLabel={`Agla bill: ${next}. Money kholo`}
      onPress={() => router.navigate('/money')}
      style={styles.chip}>
      <ReceiptIcon size={size.icon} color={semantic.money} />
      <AppText variant="label" numberOfLines={2} style={styles.words}>
        {next}
      </AppText>
    </TintedCard>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  words: { flex: 1 },
});
