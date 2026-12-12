import DateTimePicker from '@expo/ui/community/datetime-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { dueAtIST, formatTime } from '@/features/tasks/logic';
import { istClock, todayIST } from '@/lib/dates';
import { failureText } from '@/lib/errors';
import { pickedTime, pickerValue } from '@/lib/picker';
import { size, space } from '@/theme/theme';

import { MAX_WATER_ML, parseCalories, parseWaterMl, type MealLog, type WaterLog } from './logic';
import { useUpdateMeal, useUpdateWater } from './queries';
import { cleanDescription, DESCRIPTION_MAX, MAX_MEAL_CALORIES } from './validators';

export type Entry = ({ type: 'water' } & WaterLog) | ({ type: 'meal' } & MealLog);

/** Changes a saved glass or meal. Takes over the screen; saves only on Save. */
export function EditEntry({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const updateWater = useUpdateWater();
  const updateMeal = useUpdateMeal();
  const write = entry.type === 'water' ? updateWater : updateMeal;
  const [ml, setMl] = useState(entry.type === 'water' ? String(entry.ml) : '');
  const [description, setDescription] = useState(entry.type === 'meal' ? entry.description : '');
  const [calories, setCalories] = useState(entry.type === 'meal' ? String(entry.calories) : '');
  const [savedTime] = useState(() => istClock(entry.logged_at));
  const [time, setTime] = useState(savedTime);
  const [picking, setPicking] = useState(false);
  // Set before React re-renders, so a second tap on Save is ignored.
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

  // The time stays on the entry's own India day; an untouched one is not written at all.
  const day = todayIST(new Date(entry.logged_at));
  const loggedAt = time === savedTime ? null : dueAtIST(day, time);
  const future = loggedAt !== null && Date.parse(loggedAt) > Date.now();

  const water = parseWaterMl(ml);
  const meal = { description: cleanDescription(description), calories: parseCalories(calories) };
  const valid =
    entry.type === 'water' ? water !== null : meal.description !== '' && meal.calories !== null;
  const canSave = valid && !future && !write.isPending;

  const submit = () => {
    if (!canSave || saving.current) return;
    const moved = loggedAt === null ? {} : { logged_at: loggedAt };
    const options = {
      onSuccess: onClose,
      onError: () => {
        saving.current = false;
      },
    };

    if (entry.type === 'water') {
      if (water === entry.ml && loggedAt === null) return onClose();
      saving.current = true;
      updateWater.mutate({ id: entry.id, patch: { ml: water!, ...moved } }, options);
      return;
    }

    const sameCalories = meal.calories === entry.calories;
    if (sameCalories && meal.description === entry.description && loggedAt === null) {
      return onClose();
    }
    saving.current = true;
    updateMeal.mutate(
      {
        id: entry.id,
        patch: {
          description: meal.description,
          calories: meal.calories!,
          // A figure typed by hand is no longer the AI's estimate.
          estimated: sameCalories && entry.estimated,
          ...moved,
        },
      },
      options,
    );
  };

  return (
    <KeyboardAvoidingView testID="log-editor" behavior="padding" style={styles.fill}>
      <ScrollView
        contentContainerStyle={[styles.form, { paddingBottom: space.xl + insets.bottom }]}
        keyboardShouldPersistTaps="handled">
        <AppText variant="heading" accessibilityRole="header">
          {entry.type === 'water' ? 'Paani badlo' : 'Khana badlo'}
        </AppText>

        {entry.type === 'water' ? (
          <>
            <AppText variant="label" tone="text2">
              Paani (ml)
            </AppText>
            <Input
              testID="log-ml"
              accessibilityLabel="Water in ml"
              variant="amount"
              value={ml}
              onChangeText={setMl}
              editable={!write.isPending}
              keyboardType="number-pad"
              maxLength={6}
            />
            {water === null && ml !== '' && (
              <View style={styles.banner}>
                <Banner>{`Paani 1 se ${MAX_WATER_ML} ml ke beech likho.`}</Banner>
              </View>
            )}
          </>
        ) : (
          <>
            <AppText variant="label" tone="text2">
              Kya khaya
            </AppText>
            <Input
              testID="log-description"
              accessibilityLabel="What did you eat"
              value={description}
              onChangeText={setDescription}
              editable={!write.isPending}
              multiline
              maxLength={DESCRIPTION_MAX}
              style={styles.text}
            />
            <AppText variant="label" tone="text2">
              Calories (kcal)
            </AppText>
            <Input
              testID="log-calories"
              accessibilityLabel="Calories"
              variant="amount"
              value={calories}
              onChangeText={setCalories}
              editable={!write.isPending}
              keyboardType="number-pad"
              maxLength={6}
            />
            {meal.calories === null && calories !== '' && (
              <View style={styles.banner}>
                <Banner>{`Calories 1 se ${MAX_MEAL_CALORIES} ke beech likho.`}</Banner>
              </View>
            )}
          </>
        )}

        <AppText variant="label" tone="text2">
          Time (IST)
        </AppText>
        <View style={styles.line}>
          <Button
            testID="log-time"
            variant="ghost"
            label={formatTime(time)}
            disabled={write.isPending}
            onPress={() => setPicking(true)}
          />
        </View>
        {future && (
          <View style={styles.banner}>
            <Banner>Aage ka time nahi ho sakta.</Banner>
          </View>
        )}

        {picking && (
          <DateTimePicker
            mode="time"
            presentation="dialog"
            value={pickerValue(day, time)}
            onValueChange={(_event: unknown, date: Date) => {
              setTime(pickedTime(date));
              setPicking(false);
            }}
            onDismiss={() => setPicking(false)}
          />
        )}

        {write.isError && (
          <View style={styles.banner}>
            <Banner testID="log-error">
              {failureText(
                write.error,
                'Save nahi hua. Jo likha woh safe hai.',
                'Save nahi hua. Jo likha woh safe hai; internet check karke Save dabao.',
              )}
            </Banner>
          </View>
        )}

        <Button
          testID="log-save"
          label={write.isPending ? 'Saving…' : 'Save'}
          disabled={!canSave}
          busy={write.isPending}
          onPress={submit}
        />
        <Button testID="log-cancel" variant="ghost" label="Cancel" onPress={onClose} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  form: { padding: space.xl, gap: space.sm },
  line: { flexDirection: 'row' },
  text: { maxHeight: size.multilineMax },
  // Banner brings its own side margin, for lists; here the page already has one.
  banner: { marginHorizontal: -space.xl },
});
