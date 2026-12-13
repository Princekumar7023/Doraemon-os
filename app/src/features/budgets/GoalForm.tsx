/** Making, changing or deleting the savings goal, and adding money to it. Each takes over. */
import DateTimePicker from '@expo/ui/community/datetime-picker';
import { uuid } from 'expo';
import { useRef, useState, type PropsWithChildren } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { MAX_AMOUNT, parseAmount } from '@/features/money/validators';
import { formatDay } from '@/features/tasks/logic';
import { formatINR } from '@/lib/dates';
import { failureText } from '@/lib/errors';
import { pickedDay, pickerValue } from '@/lib/picker';
import { useAmounts } from '@/lib/privacy';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { useCreateGoal, useRemoveGoal, useUpdateGoal, type Goal } from './goal';

const NAME_MAX = 200;
const RANGE = `Rakam ₹0.01 se ${formatINR(MAX_AMOUNT)} ke beech likho.`;

/** What has been saved may be nothing, which `parseAmount` does not accept. */
const parseSaved = (text: string) => (/^\s*0*(\.0{0,2})?\s*$/.test(text) ? 0 : parseAmount(text));

/** Guards a write against a second tap, and lets it be tried again after a failure. */
function useOnce(onDone: () => void) {
  const busy = useRef(false);
  return (write: (options: { onSuccess: () => void; onError: () => void }) => void) => {
    if (busy.current) return;
    busy.current = true;
    write({
      onSuccess: onDone,
      onError: () => {
        busy.current = false;
      },
    });
  };
}

function Form({ title, failure, children }: PropsWithChildren<{ title: string; failure: unknown }>) {
  return (
    <Screen title={title}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {failure ? (
          <Banner testID="goal-form-error" flush>
            {failureText(failure, 'Save nahi hua.', 'Save nahi hua. Internet check karke phir try karo.')}
          </Banner>
        ) : null}
        {children}
      </ScrollView>
    </Screen>
  );
}

export function GoalForm({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const today = useToday();
  const [id] = useState(() => goal?.id ?? uuid.v4());
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal ? String(goal.target) : '');
  const [saved, setSaved] = useState(goal ? String(goal.saved) : '0');
  const [date, setDate] = useState(goal?.target_date ?? null);
  const [picking, setPicking] = useState(false);
  const create = useCreateGoal();
  const update = useUpdateGoal();
  const remove = useRemoveGoal();
  const once = useOnce(onClose);

  const targetAmount = parseAmount(target);
  const savedAmount = parseSaved(saved);
  const valid = name.trim() !== '' && targetAmount !== null && savedAmount !== null;
  const pending = create.isPending || update.isPending || remove.isPending;

  const save = () => {
    if (!valid) return;
    const values = { id, name: name.trim(), target: targetAmount, target_date: date };
    once((options) => {
      remove.reset();
      if (goal) update.mutate({ ...values, saved: savedAmount }, options);
      else create.mutate(values, options);
    });
  };

  // No `goal!` here: the React Compiler believes it, reads `goal.name` and `goal.id` while
  // rendering, and a new goal (null) crashes.
  const confirmRemove = () => {
    if (!goal) return;
    Alert.alert('Goal hatayein?', `${goal.name} aur usme jama ka hisaab hat jayega.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Hatao',
        style: 'destructive',
        onPress: () =>
          once((options) => {
            update.reset();
            remove.mutate(id, options);
          }),
      },
    ]);
  };

  // A date already gone cannot be picked again, so the picker opens on today instead.
  const opensOn = date && date > today ? date : today;

  return (
    <Form title={goal ? 'Goal badlo' : 'Naya goal'} failure={create.error ?? update.error ?? remove.error}>
      <AppText variant="label" tone="text2">
        Kis cheez ke liye?
      </AppText>
      <Input
        testID="goal-name"
        accessibilityLabel="Goal ka naam"
        value={name}
        onChangeText={setName}
        maxLength={NAME_MAX}
        autoFocus={!goal}
        placeholder="Jaise: naya phone"
      />
      <AppText variant="label" tone="text2">
        Kitna chahiye (₹)
      </AppText>
      <Input
        testID="goal-target"
        accessibilityLabel="Goal ki rakam, rupaye"
        value={target}
        onChangeText={setTarget}
        keyboardType="decimal-pad"
        maxLength={14}
      />
      {target !== '' && targetAmount === null && <Banner flush>{RANGE}</Banner>}
      {goal && (
        <>
          <AppText variant="label" tone="text2">
            Jama ab tak (₹)
          </AppText>
          <Input
            testID="goal-saved"
            accessibilityLabel="Jama ab tak, rupaye"
            value={saved}
            onChangeText={setSaved}
            keyboardType="decimal-pad"
            maxLength={14}
          />
          {savedAmount === null && <Banner flush>{`Rakam 0 se ${formatINR(MAX_AMOUNT)} ke beech likho.`}</Banner>}
        </>
      )}
      <AppText variant="label" tone="text2">
        Kab tak (zaroori nahi)
      </AppText>
      <View style={styles.line}>
        <Button
          testID="goal-date"
          variant="ghost"
          label={date ? formatDay(date) : 'Tareekh lagao'}
          onPress={() => setPicking(true)}
        />
        {date && <Button testID="goal-date-clear" variant="ghost" label="Tareekh hatao" onPress={() => setDate(null)} />}
      </View>
      {picking && (
        <DateTimePicker
          mode="date"
          presentation="dialog"
          value={pickerValue(opensOn)}
          minimumDate={pickerValue(today)}
          onValueChange={(_event: unknown, picked: Date) => {
            setDate(pickedDay(picked));
            setPicking(false);
          }}
          onDismiss={() => setPicking(false)}
        />
      )}

      <Button
        testID="goal-save"
        label={create.isPending || update.isPending ? 'Saving…' : 'Save'}
        disabled={!valid || pending}
        busy={create.isPending || update.isPending}
        onPress={save}
      />
      {goal && <Button testID="goal-remove" variant="ghost" label="Goal hatao" disabled={pending} onPress={confirmRemove} />}
      <Button testID="goal-cancel" variant="ghost" label="Cancel" onPress={onClose} />
    </Form>
  );
}

export function GoalAddForm({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  // Taken as the form opens: a retry after a lost reply must add to the same figure.
  const [base] = useState(goal.saved);
  const [text, setText] = useState('');
  const update = useUpdateGoal();
  const once = useOnce(onClose);
  const money = useAmounts();

  const amount = parseAmount(text);
  const total = amount === null ? null : (Math.round(base * 100) + Math.round(amount * 100)) / 100;
  const valid = total !== null && total <= MAX_AMOUNT;
  const now = `Abhi jama: ${money.show(base)}`;
  const next = valid ? `Naya total: ${money.show(total)}` : null;

  return (
    <Form title="Paisa jodo" failure={update.error}>
      <AppText tone="text2" accessibilityLabel={money.spoken(now)}>
        {now}
      </AppText>
      <Input
        testID="goal-add-amount"
        accessibilityLabel="Kitna joda, rupaye"
        variant="amount"
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        maxLength={14}
        autoFocus
        placeholder="Kitna? (₹)"
      />
      {text !== '' && !valid && <Banner flush>{RANGE}</Banner>}
      {next && (
        <AppText variant="strong" accessibilityLabel={money.spoken(next)}>
          {next}
        </AppText>
      )}
      <Button
        testID="goal-add-save"
        label={update.isPending ? 'Saving…' : 'Jodo'}
        disabled={!valid || update.isPending}
        busy={update.isPending}
        onPress={() => {
          if (valid) once((options) => update.mutate({ id: goal.id, saved: total }, options));
        }}
      />
      <Button testID="goal-add-cancel" variant="ghost" label="Cancel" onPress={onClose} />
    </Form>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.md },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
