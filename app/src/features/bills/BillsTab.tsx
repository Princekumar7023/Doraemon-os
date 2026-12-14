/** Unpaid bills, nearest date first, with what the coming week asks for on top. */
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { PlusIcon, WarningCircleIcon } from '@/components/ui/icons';
import { Panel } from '@/components/ui/Panel';
import { Press, tick } from '@/components/ui/Press';
import { Skeleton } from '@/components/ui/Skeleton';
import { TileEnter } from '@/features/home/TileEnter';
import { formatDay } from '@/features/tasks/logic';
import { failureText } from '@/lib/errors';
import { useAmounts } from '@/lib/privacy';
import { color, size, space, stroke } from '@/theme/theme';

import { BILL_REPEAT_LABELS, billStatus, dueThisWeek, sortBills, whenWords, type Bill } from './logic';
import { useBills } from './queries';

type Props = {
  today: string;
  /** null for a new one. */
  onEdit: (bill: Bill | null) => void;
  onPay: (bill: Bill) => void;
};

export function BillsTab({ today, onEdit, onPay }: Props) {
  const money = useAmounts();
  const list = useBills();

  if (!list.data) {
    if (!list.isError) return <Skeleton testID="bills-loading" />;
    return (
      <EmptyState
        mascot="sleepy"
        title="Bills load nahi hue."
        message={failureText(list.error, 'Phir try karo.', 'Net nahi hai.')}
        action={<Button testID="bills-retry" variant="ghost" label="Phir try karo" onPress={() => void list.refetch()} />}
      />
    );
  }

  const add = <Button testID="bill-new" icon={PlusIcon} label="Naya bill" onPress={() => onEdit(null)} />;
  if (list.data.length === 0) {
    return (
      <EmptyState
        mascot="happy"
        title="Koi bill baaki nahi."
        message="Bijli, rent ya EMI jodo, due date se pehle yaad dilaunga."
        action={add}
      />
    );
  }

  const week = dueThisWeek(list.data, today);
  const note = [
    week.count === 0 ? 'Agle 7 din mein koi bill nahi' : `${week.count} bill, late wale bhi`,
    week.unpriced > 0 ? `${week.unpriced} ka amount pata nahi` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.box}>
      <TileEnter index={0} style={styles.pad}>
        <Panel tone="blue" testID="bills-week">
          <AppText variant="label" tone="text2">
            Is hafte dene hain
          </AppText>
          <BigNumber value={week.total} format={money.show} say={money.say} tone="blue" />
          <AppText variant="caption" tone="text2">
            {note}
          </AppText>
        </Panel>
      </TileEnter>

      <View>
        {sortBills(list.data).map((bill) => {
          const status = billStatus(bill.due_on, today);
          const when =
            status === 'overdue'
              ? `Overdue · ${whenWords(bill.due_on, today)}`
              : status === 'today'
                ? 'Aaj due hai'
                : whenWords(bill.due_on, today);
          const amount = bill.amount === null ? 'Amount nahi' : money.show(bill.amount);
          return (
            <View key={bill.id} style={styles.bill}>
              {/* Not a `Row`: its divider would cut a bill off from its own button. */}
              <Press
                testID={`bill-${bill.name}`}
                accessibilityLabel={`${bill.name}, ${money.spoken(amount) ?? amount}, ${when}, ${formatDay(bill.due_on)}. Badalne ke liye dabao`}
                onPress={() => onEdit(bill)}
                style={styles.main}>
                <View style={styles.fill}>
                  <AppText variant="strong">{bill.name}</AppText>
                  <AppText variant="caption" tone="text2">
                    {`${formatDay(bill.due_on)} · ${BILL_REPEAT_LABELS[bill.repeat_rule]}`}
                  </AppText>
                  <View style={styles.status}>
                    {status !== 'upcoming' && (
                      <WarningCircleIcon size={size.iconSmall} color={color.text} weight="fill" />
                    )}
                    <AppText
                      testID={`bill-status-${bill.name}`}
                      variant="label"
                      tone={status === 'upcoming' ? 'text2' : 'text'}
                      style={styles.shrink}>
                      {when}
                    </AppText>
                  </View>
                </View>
                <AppText variant="amount">{amount}</AppText>
              </Press>
              <View style={styles.pay}>
                <Button
                  testID={`bill-pay-${bill.name}`}
                  variant="ghost"
                  label="Mark as paid"
                  accessibilityLabel={`${bill.name} paid mark karo`}
                  onPress={() => {
                    tick();
                    onPay(bill);
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.pad}>{add}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingTop: space.lg, gap: space.md },
  pad: { paddingHorizontal: space.xl },
  fill: { flex: 1, gap: space.xs },
  shrink: { flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  bill: {
    marginHorizontal: space.xl,
    paddingVertical: space.sm,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
  },
  main: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: size.touch },
  pay: { paddingTop: space.sm, alignItems: 'flex-start' },
});
