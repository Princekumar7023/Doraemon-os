import DateTimePicker from '@expo/ui/community/datetime-picker';
import { uuid } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { MAX_AMOUNT, parseAmount } from '@/features/money/validators';
import { formatDay } from '@/features/tasks/logic';
import { CATEGORIES } from '@/lib/categories';
import { formatINR } from '@/lib/dates';
import { failureText } from '@/lib/errors';
import { pickedDay, pickerValue } from '@/lib/picker';
import { STYLE_LABELS, STYLES, type RemindStyle } from '@/lib/repeat';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import {
  BILL_NAME_MAX,
  BILL_REPEAT_LABELS,
  BILL_REPEATS,
  REMIND_DAYS,
  REMIND_LABELS,
  reminderMissed,
  type Bill,
  type BillRepeat,
  type RemindDays,
} from './logic';
import { useRemoveBill, useSaveBill } from './queries';

type Props = {
  /** null for a new one. */
  bill: Bill | null;
  onClose: () => void;
};

export function BillForm({ bill, onClose }: Props) {
  const today = useToday();
  const save = useSaveBill();
  const remove = useRemoveBill();
  const [id] = useState(() => bill?.id ?? uuid.v4());
  const [name, setName] = useState(bill?.name ?? '');
  const [amountText, setAmount] = useState(bill?.amount ? String(bill.amount) : '');
  const [dueOn, setDueOn] = useState(bill?.due_on ?? today);
  const [repeat, setRepeat] = useState<BillRepeat>(bill?.repeat_rule ?? 'monthly');
  const [remind, setRemind] = useState<RemindDays>(bill?.remind_days ?? 1);
  const [style, setStyle] = useState<RemindStyle>(bill?.remind_style ?? 'alarm');
  const [category, setCategory] = useState(bill?.category ?? 'Bills');
  const [picking, setPicking] = useState(false);
  // Read once: the hint is about the moment the form was opened.
  const [now] = useState(() => Date.now());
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

  const amount = amountText.trim() === '' ? null : parseAmount(amountText);
  const badAmount = amountText.trim() !== '' && amount === null;
  const busy = save.isPending || remove.isPending;
  const canSave = name.trim() !== '' && !badAmount && !busy;

  const submit = () => {
    if (!canSave || saving.current) return;
    saving.current = true;
    // A new date or repeat starts the schedule again from the date shown.
    const first = bill && bill.due_on === dueOn && bill.repeat_rule === repeat ? bill.first_due_on : dueOn;
    save.mutate(
      {
        id,
        name: name.trim(),
        amount,
        due_on: dueOn,
        first_due_on: first,
        repeat_rule: repeat,
        remind_days: remind,
        remind_style: style,
        category,
      },
      {
        onSuccess: onClose,
        onError: () => {
          saving.current = false;
        },
      },
    );
  };

  const confirmRemove = () =>
    Alert.alert('Bill hatayein?', 'Iske reminder band ho jayenge. Purani payments Money mein rahengi.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Hatao', style: 'destructive', onPress: () => remove.mutate(id, { onSuccess: onClose }) },
    ]);

  return (
    <Screen title={bill ? 'Bill badlo' : 'Naya bill'}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Input
          testID="bill-name"
          accessibilityLabel="Bill ka naam"
          value={name}
          onChangeText={setName}
          maxLength={BILL_NAME_MAX}
          autoFocus={!bill}
          placeholder="Naam, jaise Bijli"
        />
        <Input
          testID="bill-amount"
          accessibilityLabel="Amount rupaye mein, zaroori nahi"
          variant="amount"
          value={amountText}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          maxLength={14}
          placeholder="Amount (₹), optional"
        />
        {badAmount && <Banner>{`Amount ₹0.01 se ${formatINR(MAX_AMOUNT)} ke beech likho.`}</Banner>}

        <AppText variant="label" tone="text2">
          Due date
        </AppText>
        <View style={styles.line}>
          <Button testID="bill-date" variant="ghost" label={formatDay(dueOn)} onPress={() => setPicking(true)} />
        </View>
        {picking && (
          <DateTimePicker
            mode="date"
            presentation="dialog"
            value={pickerValue(dueOn)}
            onValueChange={(_event: unknown, date: Date) => {
              setDueOn(pickedDay(date));
              setPicking(false);
            }}
            onDismiss={() => setPicking(false)}
          />
        )}

        <AppText variant="label" tone="text2">
          Repeat
        </AppText>
        <View style={styles.line} accessibilityRole="radiogroup">
          {BILL_REPEATS.map((one) => (
            <Chip
              key={one}
              testID={`bill-repeat-${one}`}
              accessibilityRole="radio"
              label={BILL_REPEAT_LABELS[one]}
              selected={repeat === one}
              onPress={() => setRepeat(one)}
            />
          ))}
        </View>

        <AppText variant="label" tone="text2">
          Yaad dilana
        </AppText>
        <View style={styles.line} accessibilityRole="radiogroup">
          {REMIND_DAYS.map((days) => (
            <Chip
              key={days}
              testID={`bill-remind-${days}`}
              accessibilityRole="radio"
              label={REMIND_LABELS[days]}
              selected={remind === days}
              onPress={() => setRemind(days)}
            />
          ))}
        </View>
        <View style={styles.line} accessibilityRole="radiogroup">
          {STYLES.map((one) => (
            <Chip
              key={one}
              testID={`bill-style-${one}`}
              accessibilityRole="radio"
              label={STYLE_LABELS[one]}
              selected={style === one}
              onPress={() => setStyle(one)}
            />
          ))}
        </View>
        <AppText variant="caption" tone="text2">
          Reminder subah 9 baje aata hai. Settings mein Task reminders on hona chahiye.
        </AppText>
        {reminderMissed(dueOn, remind, now) && (
          <Banner tone="warning">Is baar ke reminder ka time nikal chuka hai.</Banner>
        )}

        <AppText variant="label" tone="text2">
          Category
        </AppText>
        <View style={styles.line} accessibilityRole="radiogroup">
          {CATEGORIES.expense.map((one) => (
            <Chip
              key={one}
              testID={`bill-category-${one}`}
              accessibilityRole="radio"
              label={one}
              selected={category === one}
              onPress={() => setCategory(one)}
            />
          ))}
        </View>

        {save.isError && (
          <Banner testID="bill-error">
            {failureText(save.error, 'Save nahi hua.', 'Save nahi hua. Internet check karo.')}
          </Banner>
        )}
        {remove.isError && (
          <Banner>{failureText(remove.error, 'Hata nahi paye.', 'Hata nahi paye. Internet check karo.')}</Banner>
        )}
        <Button
          testID="bill-save"
          label={save.isPending ? 'Saving…' : 'Save'}
          busy={save.isPending}
          disabled={!canSave}
          onPress={submit}
        />
        <Button testID="bill-cancel" variant="ghost" label="Cancel" onPress={onClose} />
        {bill && (
          <Button testID="bill-remove" variant="ghost" label="Bill hatao" disabled={busy} onPress={confirmRemove} />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.md },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
