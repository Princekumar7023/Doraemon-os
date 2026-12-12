import { uuid } from 'expo';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TrashIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { color, size, space, stroke } from '@/theme/theme';

import {
  DESCRIPTION_MAX,
  MAX_ITEM_CALORIES,
  MAX_ITEMS,
  MAX_MEAL_CALORIES,
  NAME_MAX,
  validateMealEstimate,
  type MealEstimate,
} from './validators';

/** An item while it is being edited: the calories are whatever has been typed. */
export type DraftItem = { key: string; name: string; calories: string };

/** What the AI proposes; the id is fixed here so that a retried Confirm cannot save twice. */
export type Draft = { id: string; description: string; items: DraftItem[]; editing: boolean };

export function toMealDraft(description: string, estimate: MealEstimate): Draft {
  return {
    id: uuid.v4(),
    description,
    editing: false,
    items: estimate.items.map(({ name, calories }) => ({
      key: uuid.v4(),
      name,
      calories: String(calories),
    })),
  };
}

/** The items as they would be saved, checked like the AI's own; null if they cannot be. */
export function checkItems(items: DraftItem[]): MealEstimate | null {
  return validateMealEstimate({
    items: items.map(({ name, calories }) => ({
      name,
      calories: /^\s*\d+\s*$/.test(calories) ? Number(calories) : NaN,
    })),
  });
}

type Props = {
  draft: Draft;
  onChange: (draft: Draft) => void;
  disabled: boolean;
};

/** The proposed meal. It can be read, or opened up and corrected, before anything is saved. */
export function MealPreview({ draft, onChange, disabled }: Props) {
  const total = checkItems(draft.items)?.total;
  const setItem = (key: string, patch: Partial<DraftItem>) =>
    onChange({
      ...draft,
      items: draft.items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    });

  return (
    <View testID="meal-preview" style={styles.preview}>
      <AppText variant="label" tone="text2">
        Estimate (AI ka andaaza). Abhi saved nahi hai.
      </AppText>

      {draft.editing ? (
        <>
          <Input
            testID="meal-description"
            accessibilityLabel="What did you eat"
            value={draft.description}
            onChangeText={(description) => onChange({ ...draft, description })}
            editable={!disabled}
            multiline
            maxLength={DESCRIPTION_MAX}
            style={styles.text}
          />
          {draft.items.map((item, index) => (
            <View key={item.key} style={styles.item}>
              <View style={styles.name}>
                <Input
                  testID={`item-name-${index}`}
                  accessibilityLabel="Item name"
                  value={item.name}
                  onChangeText={(name) => setItem(item.key, { name })}
                  editable={!disabled}
                  maxLength={NAME_MAX}
                  placeholder="Item"
                />
              </View>
              <View style={styles.calories}>
                <Input
                  testID={`item-calories-${index}`}
                  accessibilityLabel="Item calories"
                  value={item.calories}
                  onChangeText={(calories) => setItem(item.key, { calories })}
                  editable={!disabled}
                  keyboardType="number-pad"
                  maxLength={5}
                  placeholder="kcal"
                />
              </View>
              <IconButton
                testID={`item-remove-${index}`}
                icon={TrashIcon}
                label={`Remove ${item.name || 'item'}`}
                onPress={() => {
                  if (disabled) return;
                  onChange({ ...draft, items: draft.items.filter((i) => i.key !== item.key) });
                }}
              />
            </View>
          ))}
          <View style={styles.line}>
            <Button
              testID="item-add"
              variant="ghost"
              label="Item add karo"
              disabled={disabled || draft.items.length >= MAX_ITEMS}
              onPress={() =>
                onChange({
                  ...draft,
                  items: [...draft.items, { key: uuid.v4(), name: '', calories: '' }],
                })
              }
            />
          </View>
        </>
      ) : (
        <>
          <AppText variant="strong">{draft.description}</AppText>
          {draft.items.map((item) => (
            <AppText key={item.key} tone="text2">
              {`${item.name} · ${item.calories} kcal`}
            </AppText>
          ))}
        </>
      )}

      {total === undefined ? (
        <View style={styles.banner}>
          <Banner>
            {`Har item ka naam aur 0-${MAX_ITEM_CALORIES} calories likho. Total 1 se ${MAX_MEAL_CALORIES} ke beech.`}
          </Banner>
        </View>
      ) : (
        <AppText variant="amount" tone="green">
          {`~${total} kcal`}
        </AppText>
      )}

      {!draft.editing && (
        <View style={styles.line}>
          <Button
            testID="meal-edit-items"
            variant="ghost"
            label="Items badlo"
            disabled={disabled}
            onPress={() => onChange({ ...draft, editing: true })}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: {
    gap: space.sm,
    marginHorizontal: space.xl,
    paddingBottom: space.md,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.divider,
  },
  text: { maxHeight: size.multilineMax },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 2 },
  calories: { flex: 1 },
  line: { flexDirection: 'row' },
  // Banner brings its own side margin, for lists; the preview already has one.
  banner: { marginHorizontal: -space.xl },
});
