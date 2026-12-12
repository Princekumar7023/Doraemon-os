import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner, Toast } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { MAX_GOAL, parseGoal } from '@/features/health/logic';
import { useGoals, useSaveGoals } from '@/features/health/queries';
import { failureText } from '@/lib/errors';
import { motion, space } from '@/theme/theme';

/** The daily water and calorie goals. */
export function GoalsForm({ userId }: { userId: string }) {
  const goals = useGoals();
  const save = useSaveGoals();
  // Only what has been typed over the saved values.
  const [typed, setTyped] = useState<{ water?: string; calories?: string }>({});
  const [saved, setSaved] = useState(false);
  // Set before React re-renders, so a second tap on Save is ignored.
  const saving = useRef(false);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), motion.toastMs);
    return () => clearTimeout(timer);
  }, [saved]);

  if (!goals.data) {
    // No defaults here: saving a form full of them would overwrite the real goals.
    if (!goals.isError) return <Skeleton testID="goals-loading" />;
    return (
      <View style={styles.form}>
        <AppText>Goal load nahi hue.</AppText>
        <Button
          testID="goals-retry"
          variant="ghost"
          label="Phir try karo"
          onPress={() => void goals.refetch()}
        />
      </View>
    );
  }

  const water = typed.water ?? String(goals.data.water_goal_ml);
  const calories = typed.calories ?? String(goals.data.calorie_goal);
  const next = { water_goal_ml: parseGoal(water), calorie_goal: parseGoal(calories) };
  const valid = next.water_goal_ml !== null && next.calorie_goal !== null;
  const changed =
    next.water_goal_ml !== goals.data.water_goal_ml ||
    next.calorie_goal !== goals.data.calorie_goal;
  const canSave = valid && changed && !save.isPending;

  const change = (patch: { water?: string; calories?: string }) => {
    setSaved(false);
    setTyped((current) => ({ ...current, ...patch }));
  };

  const submit = () => {
    if (!canSave || saving.current) return;
    saving.current = true;
    save.mutate(
      {
        userId,
        goals: { water_goal_ml: next.water_goal_ml!, calorie_goal: next.calorie_goal! },
      },
      {
        onSuccess: () => {
          setTyped({});
          setSaved(true);
        },
        onSettled: () => {
          saving.current = false;
        },
      },
    );
  };

  return (
    <View style={styles.form}>
      <AppText variant="heading" accessibilityRole="header">
        Roz ke goal
      </AppText>
      <AppText variant="label" tone="text2">
        Paani (ml)
      </AppText>
      <Input
        testID="goal-water"
        accessibilityLabel="Water goal in ml"
        value={water}
        onChangeText={(value) => change({ water: value })}
        editable={!save.isPending}
        keyboardType="number-pad"
        maxLength={6}
      />
      <AppText variant="label" tone="text2">
        Calories (kcal)
      </AppText>
      <Input
        testID="goal-calories"
        accessibilityLabel="Calorie goal in kcal"
        value={calories}
        onChangeText={(value) => change({ calories: value })}
        editable={!save.isPending}
        keyboardType="number-pad"
        maxLength={6}
      />
      {!valid && (
        <View style={styles.banner}>
          <Banner>{`Goal 1 se ${MAX_GOAL} ke beech likho.`}</Banner>
        </View>
      )}
      {save.isError && (
        <View style={styles.banner}>
          <Banner testID="goal-error">
            {failureText(
              save.error,
              'Goal save nahi hua.',
              'Goal save nahi hua. Internet check karke Save dabao.',
            )}
          </Banner>
        </View>
      )}
      <Button
        testID="goal-save"
        label={save.isPending ? 'Saving…' : 'Save goals'}
        disabled={!canSave}
        busy={save.isPending}
        onPress={submit}
      />
      {saved && <Toast>Goal save ho gaya</Toast>}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.sm },
  // Banner brings its own side margin, for lists; here the page already has one.
  banner: { marginHorizontal: -space.xl },
});
