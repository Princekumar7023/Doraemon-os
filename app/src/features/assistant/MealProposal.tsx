/**
 * A meal the Assistant proposed. The Assistant's own calories are thrown away: the description goes
 * through the same path as the Health screen (estimate_meal, then parseMeal and toDraftItems), so
 * calories come from the food table, and only a food the table lacks uses the AI's guess, labelled.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner, type BannerTone } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ArrowClockwiseIcon, TrashIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { foodById } from '@/features/health/foods';
import {
  checkItems,
  isChosen,
  isEstimate,
  mealMacros,
  parseMeal,
  pickSize,
  portionText,
  savedItems,
  setCalories,
  sizeChoices,
  SOURCE_LABEL,
  toDraftItems,
  type DraftItem,
} from '@/features/health/meal';
import { cleanDescription, DESCRIPTION_MAX, MAX_ITEM_CALORIES, MAX_MEAL_CALORIES } from '@/features/health/validators';
import { AiError, AiOfflineError, callAi } from '@/lib/ai';
import { size, space } from '@/theme/theme';

import type { MealToSave } from './actions';

const NO_FOOD = 'Khana samajh nahi aaya. Edit karke thoda detail likho.';
const UNEXPECTED = 'Kuch galat ho gaya. Phir try karo.';
const SIZE_LABEL = { small: 'Small', medium: 'Medium', large: 'Large' } as const;

type Estimate =
  | { status: 'working' }
  | { status: 'ready'; items: DraftItem[] }
  | { status: 'failed'; message: string; tone: BannerTone };

/**
 * The meal's items, worked out once when the proposal arrives and again on request. `initial` is
 * null for a proposal that is not a meal: then nothing is asked.
 */
export function useMealEstimate(initial: string | null) {
  const [description, setDescription] = useState(initial ?? '');
  const [estimate, setEstimate] = useState<Estimate>({ status: 'working' });
  const request = useRef(0);

  const run = useCallback(async (text: string) => {
    const mine = ++request.current;
    setEstimate({ status: 'working' });
    try {
      const parsed = await callAi('estimate_meal', { text }, (raw) => {
        const items = (raw as { items?: unknown } | null)?.items;
        if (Array.isArray(items) && items.length === 0) return null;
        const meal = parseMeal(raw);
        if (!meal) throw new Error('unusable estimate');
        return meal;
      });
      if (mine !== request.current) return;
      setEstimate(
        parsed
          ? { status: 'ready', items: toDraftItems(parsed) }
          : { status: 'failed', message: NO_FOOD, tone: 'error' },
      );
    } catch (error) {
      if (mine !== request.current) return;
      setEstimate({
        status: 'failed',
        message: error instanceof AiError ? error.message : UNEXPECTED,
        tone: error instanceof AiOfflineError ? 'offline' : 'error',
      });
    }
  }, []);

  // Once, when the proposal first shows. The ref keeps a second mount in development from asking twice.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || initial === null) return;
    started.current = true;
    void run(initial);
  }, [initial, run]);

  const retry = () => {
    const text = cleanDescription(description);
    if (text) void run(text);
  };
  const setItems = (items: DraftItem[]) => setEstimate({ status: 'ready', items });

  return { description, setDescription, estimate, retry, setItems };
}

export type MealState = ReturnType<typeof useMealEstimate>;

/** The meal as it would be saved, or null while it cannot be. */
export function mealToSave({ description, estimate }: MealState): MealToSave | null {
  if (estimate.status !== 'ready') return null;
  const checked = checkItems(estimate.items);
  const eaten = cleanDescription(description);
  if (!checked || !eaten) return null;
  return {
    type: 'log_meal',
    description: eaten,
    calories: checked.total,
    estimated: isEstimate(estimate.items),
    items: savedItems(estimate.items),
    macros: mealMacros(estimate.items),
  };
}

function portionLine(item: DraftItem): string {
  const food = item.foodId ? foodById(item.foodId) : null;
  const grams = /^\d+$/.test(item.grams) ? `${item.grams} g` : null;
  return [
    item.source === 'manual' ? null : portionText(item),
    item.source === 'manual' ? null : grams,
    food ? `${SOURCE_LABEL.table}: ${food.name}` : SOURCE_LABEL[item.source],
  ]
    .filter(Boolean)
    .join(' · ');
}

type Props = { meal: MealState; editing: boolean; disabled: boolean };

export function MealBody({ meal, editing, disabled }: Props) {
  const { description, setDescription, estimate, retry, setItems } = meal;
  const items = estimate.status === 'ready' ? estimate.items : [];
  const total = estimate.status === 'ready' ? checkItems(items)?.total : undefined;
  const setItem = (next: DraftItem) => setItems(items.map((item) => (item.key === next.key ? next : item)));

  return (
    <View style={styles.box}>
      {editing ? (
        <>
          <Input
            testID="edit-description"
            accessibilityLabel="Kya khaya"
            value={description}
            onChangeText={setDescription}
            editable={!disabled}
            multiline
            maxLength={DESCRIPTION_MAX}
            style={styles.multiline}
          />
          <Button
            variant="ghost"
            testID="meal-reestimate"
            icon={ArrowClockwiseIcon}
            label="Calories phir se nikaalo"
            disabled={disabled || !cleanDescription(description) || estimate.status === 'working'}
            onPress={retry}
          />
        </>
      ) : (
        <AppText variant="strong">{description}</AppText>
      )}

      {estimate.status === 'working' && (
        <AppText testID="meal-estimating" tone="text2" accessibilityLiveRegion="polite">
          Calories food table se nikaal raha hoon...
        </AppText>
      )}

      {estimate.status === 'failed' && (
        <>
          <Banner flush alert testID="meal-estimate-error" tone={estimate.tone}>
            {estimate.message}
          </Banner>
          {!editing && (
            <Button variant="ghost" testID="meal-retry" icon={ArrowClockwiseIcon} label="Phir try karo" disabled={disabled} onPress={retry} />
          )}
        </>
      )}

      {items.map((item, index) => (
        <View key={item.key} style={styles.item}>
          <AppText>{`${item.name} · ${item.calories || '?'} kcal`}</AppText>
          <AppText testID={`item-portion-${index}`} variant="caption" tone="text2">
            {portionLine(item)}
          </AppText>
          {editing && (
            <View style={styles.line}>
              {sizeChoices(item).map((choice) => (
                <Chip
                  accessibilityRole="radio"
                  key={choice.size}
                  testID={`item-size-${index}-${choice.size}`}
                  label={SIZE_LABEL[choice.size]}
                  selected={isChosen(item, choice)}
                  disabled={disabled}
                  onPress={() => setItem(pickSize(item, choice))}
                />
              ))}
              <View style={styles.kcal}>
                <Input
                  testID={`item-calories-${index}`}
                  accessibilityLabel={`${item.name} calories`}
                  value={item.calories}
                  onChangeText={(text) => setItem(setCalories(item, text))}
                  editable={!disabled}
                  keyboardType="number-pad"
                  maxLength={4}
                  placeholder="kcal"
                />
              </View>
              {items.length > 1 && (
                <Button
                  variant="ghost"
                  testID={`item-remove-${index}`}
                  icon={TrashIcon}
                  label="Hatao"
                  accessibilityLabel={`${item.name} hatao`}
                  disabled={disabled}
                  onPress={() => setItems(items.filter((other) => other.key !== item.key))}
                />
              )}
            </View>
          )}
        </View>
      ))}

      {estimate.status === 'ready' &&
        (total === undefined ? (
          <Banner flush alert>{`Har item ki 0-${MAX_ITEM_CALORIES} calories chahiye; total 1 se ${MAX_MEAL_CALORIES} ke beech. Edit karke likho.`}</Banner>
        ) : (
          <AppText variant="amount" tone="green">
            {`~${total} kcal${isEstimate(items) ? ' (kuch andaza)' : ''}`}
          </AppText>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  item: { gap: space.xs },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  kcal: { flexBasis: size.multilineMax, flexGrow: 1 },
  multiline: { maxHeight: size.multilineMax },
});
