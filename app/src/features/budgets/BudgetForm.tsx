/** One budget: set it, change it or remove it. Takes over the screen. */
import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { MAX_AMOUNT, parseAmount } from '@/features/money/validators';
import { formatINR } from '@/lib/dates';
import { failureText } from '@/lib/errors';
import { space } from '@/theme/theme';

import { useRemoveBudget, useSaveBudget } from './queries';

type Props = {
  category: string;
  /** "Poora mahina" or the category's name. */
  name: string;
  limit: number | undefined;
  onClose: () => void;
};

export function BudgetForm({ category, name, limit, onClose }: Props) {
  const [text, setText] = useState(limit === undefined ? '' : String(limit));
  const save = useSaveBudget();
  const remove = useRemoveBudget();
  // Set before React re-renders, so a second tap is ignored.
  const busy = useRef(false);
  const amount = parseAmount(text);
  const pending = save.isPending || remove.isPending;
  const failure = save.error ?? remove.error;

  const done = {
    onSuccess: onClose,
    onError: () => {
      busy.current = false;
    },
  };

  const submit = () => {
    if (amount === null || busy.current) return;
    busy.current = true;
    remove.reset();
    save.mutate({ category, monthly_limit: amount }, done);
  };

  const confirmRemove = () =>
    Alert.alert('Budget hatayein?', `${name} ka budget hat jayega. Kharch waise hi rahega.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Hatao',
        style: 'destructive',
        onPress: () => {
          if (busy.current) return;
          busy.current = true;
          save.reset();
          remove.mutate(category, done);
        },
      },
    ]);

  return (
    <Screen title={`${name} ka budget`}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Input
          testID="budget-amount"
          accessibilityLabel="Mahine ki limit, rupaye"
          variant="amount"
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          maxLength={14}
          autoFocus
          placeholder="Limit (₹)"
        />
        {text !== '' && amount === null && (
          <Banner flush>{`Limit ₹0.01 se ${formatINR(MAX_AMOUNT)} ke beech likho.`}</Banner>
        )}
        <AppText variant="caption" tone="text2">
          Yeh har mahine ki limit hai.
        </AppText>
        {failure && (
          <Banner testID="budget-form-error" flush>
            {failureText(failure, 'Save nahi hua.', 'Save nahi hua. Internet check karke phir try karo.')}
          </Banner>
        )}
        <Button
          testID="budget-save"
          label={save.isPending ? 'Saving…' : 'Save'}
          disabled={amount === null || pending}
          busy={save.isPending}
          onPress={submit}
        />
        {limit !== undefined && (
          <Button testID="budget-remove" variant="ghost" label="Budget hatao" disabled={pending} onPress={confirmRemove} />
        )}
        <Button testID="budget-cancel" variant="ghost" label="Cancel" onPress={onClose} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, gap: space.md },
});
