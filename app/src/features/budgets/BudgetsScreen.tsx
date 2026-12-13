/**
 * "Budget aur bachat", opened from Money. A form takes over the screen; the Android back button
 * closes the form first, then the screen.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ArrowLeftIcon } from '@/components/ui/icons';
import { Screen } from '@/components/ui/Screen';
import { space } from '@/theme/theme';

import { BudgetForm } from './BudgetForm';
import { BudgetList, budgetName } from './BudgetList';
import { limitOf, useBudgets } from './queries';

type Form = { kind: 'budget'; category: string };

export function BudgetsScreen({ onClose }: { onClose: () => void }) {
  const budgets = useBudgets();
  const [form, setForm] = useState<Form | null>(null);
  const close = useCallback(() => setForm(null), []);

  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        if (form) close();
        else onClose();
        return true;
      });
      return () => listener.remove();
    }, [form, close, onClose]),
  );

  if (form) {
    return (
      <BudgetForm
        category={form.category}
        name={budgetName(form.category)}
        limit={limitOf(budgets.data, form.category)}
        onClose={close}
      />
    );
  }

  return (
    <Screen title="Budget aur bachat">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.back}>
          <Button testID="budgets-back" variant="ghost" icon={ArrowLeftIcon} label="Wapas" onPress={onClose} />
        </View>
        <BudgetList onPick={(category) => setForm({ kind: 'budget', category })} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space.xxl },
  back: { flexDirection: 'row', paddingHorizontal: space.xl, paddingTop: space.sm },
});
