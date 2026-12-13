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
import type { Goal } from './goal';
import { GoalAddForm, GoalForm } from './GoalForm';
import { GoalSection } from './GoalSection';
import { limitOf, useBudgets } from './queries';
import { TipPreview } from './TipPreview';
import type { Tip } from './tips';
import { TipsSection } from './TipsSection';

// A goal form keeps the goal as it was when opened.
type Form =
  | { kind: 'budget'; category: string }
  | { kind: 'goal'; goal: Goal | null }
  | { kind: 'goal-add'; goal: Goal }
  | { kind: 'tip'; tip: Tip };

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

  if (form?.kind === 'goal') return <GoalForm goal={form.goal} onClose={close} />;
  if (form?.kind === 'goal-add') return <GoalAddForm goal={form.goal} onClose={close} />;
  if (form?.kind === 'tip') return <TipPreview tip={form.tip} onClose={close} />;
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
        <GoalSection
          onNew={() => setForm({ kind: 'goal', goal: null })}
          onEdit={(goal) => setForm({ kind: 'goal', goal })}
          onAdd={(goal) => setForm({ kind: 'goal-add', goal })}
        />
        <TipsSection onApply={(tip) => setForm({ kind: 'tip', tip })} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space.xxl },
  back: { flexDirection: 'row', paddingHorizontal: space.xl, paddingTop: space.sm },
});
