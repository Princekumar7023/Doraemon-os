/** "Mark as paid": the expense it would add, to check and change. Saved only on Confirm. */
import DateTimePicker from '@expo/ui/community/datetime-picker';
import { uuid } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { rememberAccount, useLastAccount } from '@/features/accounts/lastAccount';
import { accountOf } from '@/features/accounts/logic';
import { useAccounts } from '@/features/accounts/queries';
import { AccountPicker } from '@/features/money/EntryExtras';
import { MAX_AMOUNT, NOTE_MAX, parseAmount } from '@/features/money/validators';
import { dismissBillReminder } from '@/features/notifications/schedule';
import { formatDay } from '@/features/tasks/logic';
import { CATEGORIES } from '@/lib/categories';
import { formatINR } from '@/lib/dates';
import { failureText } from '@/lib/errors';
import { pickedDay, pickerValue } from '@/lib/picker';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { nextDue, type Bill } from './logic';
import { usePayBill } from './queries';

type Props = { bill: Bill; onClose: () => void };

export function PayBill({ bill: given, onClose }: Props) {
  // As it was when the button was tapped: a reload underneath must not change what is confirmed.
  const [bill] = useState(given);
  const [transactionId] = useState(() => uuid.v4());
  const today = useToday();
  const pay = usePayBill();
  const accounts = useAccounts().data ?? [];
  const lastAccount = useLastAccount();
  const [note, setNote] = useState(bill.name);
  const [amountText, setAmount] = useState(bill.amount === null ? '' : String(bill.amount));
  const [category, setCategory] = useState(bill.category);
  const [chosen, setChosen] = useState<string | null>(null);
  const [pickedOn, setPickedOn] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const saving = useRef(false);

  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        onClose();
        return true;
      });
      return () => listener.remove();
    }, [onClose]),
  );

  const amount = parseAmount(amountText);
  const paidOn = pickedOn ?? today;
  const next = nextDue(bill, bill.due_on);
  const accountId = accountOf(accounts, chosen ?? lastAccount)?.id ?? null;
  const moved = (pay.error as { code?: string } | null)?.code === '55000';
  const canSave = amount !== null && !pay.isPending && !moved;

  const confirm = () => {
    if (!canSave || amount === null || saving.current) return;
    saving.current = true;
    pay.mutate(
      {
        billId: bill.id,
        dueOn: bill.due_on,
        nextDueOn: next,
        transactionId,
        amount,
        category,
        note: note.trim(),
        accountId,
        paidOn,
      },
      {
        onSuccess: () => {
          if (accountId) rememberAccount(accountId);
          dismissBillReminder(bill.id, bill.due_on);
          onClose();
        },
        onError: () => {
          saving.current = false;
        },
      },
    );
  };

  return (
    <Screen title="Bill paid">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText>{`${bill.name}, due ${formatDay(bill.due_on)}. Yeh kharch abhi saved nahi hai.`}</AppText>
        <Input
          testID="pay-amount"
          accessibilityLabel="Amount in rupees"
          variant="amount"
          value={amountText}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          maxLength={14}
          autoFocus={bill.amount === null}
          placeholder="Amount (₹)"
        />
        {amount === null && amountText !== '' && (
          <Banner>{`Amount ₹0.01 se ${formatINR(MAX_AMOUNT)} ke beech likho.`}</Banner>
        )}
        <Input
          testID="pay-note"
          accessibilityLabel="Note"
          value={note}
          onChangeText={setNote}
          maxLength={NOTE_MAX}
          placeholder="Note"
        />
        <View style={styles.line} accessibilityRole="radiogroup">
          {CATEGORIES.expense.map((one) => (
            <Chip
              key={one}
              testID={`pay-category-${one}`}
              accessibilityRole="radio"
              label={one}
              selected={category === one}
              onPress={() => setCategory(one)}
            />
          ))}
        </View>
        <AccountPicker index={0} accounts={accounts} selected={accountId ?? undefined} onSelect={setChosen} />
        <View style={styles.line}>
          <Button testID="pay-date" variant="ghost" label={formatDay(paidOn)} onPress={() => setPicking(true)} />
        </View>
        {picking && (
          <DateTimePicker
            mode="date"
            presentation="dialog"
            value={pickerValue(paidOn)}
            maximumDate={pickerValue(today)}
            onValueChange={(_event: unknown, date: Date) => {
              const day = pickedDay(date);
              setPickedOn(day > today ? today : day);
              setPicking(false);
            }}
            onDismiss={() => setPicking(false)}
          />
        )}
        <AppText testID="pay-next" tone="text2">
          {next ? `Agla due: ${formatDay(next)}` : 'Yeh bill iske baad archive ho jayega.'}
        </AppText>

        {pay.isError && (
          <Banner testID="pay-error">
            {moved
              ? 'Yeh bill pehle hi aage badh chuka hai. Wapas jaake dekho.'
              : failureText(pay.error, 'Save nahi hua.', 'Save nahi hua. Internet check karke Confirm dobara dabao.')}
          </Banner>
        )}
        <Button
          testID="pay-confirm"
          label={pay.isPending ? 'Saving…' : 'Confirm'}
          busy={pay.isPending}
          disabled={!canSave}
          onPress={confirm}
        />
        <Button testID="pay-cancel" variant="ghost" label="Cancel" onPress={onClose} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.md },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
