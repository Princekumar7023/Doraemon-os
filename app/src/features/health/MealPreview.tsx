import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { TrashIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { color, size, space, stroke } from '@/theme/theme';

import { foodById } from './foods';
import {
  checkItems,
  hasGrams,
  isChosen,
  isEstimate,
  MAX_GRAMS,
  mealMacros,
  newItem,
  parseGrams,
  pickSize,
  portionText,
  renameItem,
  setCalories,
  setGrams,
  sizeChoices,
  SOURCE_LABEL,
  toDraftItems,
  type DraftItem,
  type ParsedItem,
} from './meal';
import {
  DESCRIPTION_MAX,
  MAX_ITEM_CALORIES,
  MAX_ITEMS,
  MAX_MEAL_CALORIES,
  NAME_MAX,
} from './validators';

/** What is proposed; the id is fixed here so that a retried Confirm cannot save twice. */
export type Draft = { id: string; description: string; items: DraftItem[]; editing: boolean };

export function toMealDraft(id: string, description: string, parsed: ParsedItem[]): Draft {
  const items = toDraftItems(parsed);
  // Opened for editing straight away if something still has to be typed.
  return { id, description, items, editing: items.some((item) => item.calories === '') };
}

const SIZE_LABEL = { small: 'Small', medium: 'Medium', large: 'Large' } as const;

type Props = {
  draft: Draft;
  onChange: (draft: Draft) => void;
  disabled: boolean;
};

/** The proposed meal. Portions, and if need be the items, can be corrected before it is saved. */
export function MealPreview({ draft, onChange, disabled }: Props) {
  const total = checkItems(draft.items)?.total;
  const macros = mealMacros(draft.items);
  const grams = (value: number | null) => (value === null ? '—' : `${value} g`);
  const badGrams = draft.items.some(
    (item) => hasGrams(item) && parseGrams(item.grams) === null,
  );
  const setItem = (next: DraftItem) =>
    onChange({
      ...draft,
      items: draft.items.map((item) => (item.key === next.key ? next : item)),
    });

  return (
    <View testID="meal-preview" style={styles.preview}>
      <AppText variant="label" tone="text2">
        {isEstimate(draft.items)
          ? 'Estimate (AI ka andaaza). Abhi saved nahi hai.'
          : 'Table se hisaab. Abhi saved nahi hai.'}
      </AppText>

      {draft.editing ? (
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
      ) : (
        <AppText variant="strong">{draft.description}</AppText>
      )}

      {draft.items.map((item, index) => (
        <View key={item.key} style={styles.item}>
          {draft.editing ? (
            <View style={styles.row}>
              <View style={styles.name}>
                <Input
                  testID={`item-name-${index}`}
                  accessibilityLabel="Item name"
                  value={item.name}
                  onChangeText={(name) => setItem(renameItem(item, name))}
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
                  onChangeText={(calories) => setItem(setCalories(item, calories))}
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
          ) : (
            <AppText>{`${item.name} · ${item.calories || '?'} kcal`}</AppText>
          )}
          <Portion item={item} index={index} disabled={disabled} onChange={setItem} />
        </View>
      ))}

      {draft.editing && (
        <View style={styles.line}>
          <Button
            testID="item-add"
            variant="ghost"
            label="Item add karo"
            disabled={disabled || draft.items.length >= MAX_ITEMS}
            onPress={() => onChange({ ...draft, items: [...draft.items, newItem()] })}
          />
        </View>
      )}

      {total === undefined ? (
        <View style={styles.banner}>
          <Banner>
            {badGrams
              ? `Har item ke grams 1 se ${MAX_GRAMS} ke beech likho.`
              : `Har item ka naam aur 0-${MAX_ITEM_CALORIES} calories likho. Total 1 se ${MAX_MEAL_CALORIES} ke beech.`}
          </Banner>
        </View>
      ) : (
        <AppText variant="amount" tone="green">
          {`~${total} kcal`}
        </AppText>
      )}
      <AppText testID="meal-macros" variant="caption" tone="text2">
        {`Protein ${grams(macros.protein_g)} · Carbs ${grams(macros.carbs_g)} · Fat ${grams(macros.fat_g)} · Fibre ${grams(macros.fibre_g)} (AI ka andaaza)`}
      </AppText>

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

type PortionProps = {
  item: DraftItem;
  index: number;
  disabled: boolean;
  onChange: (item: DraftItem) => void;
};

/** How much of an item was assumed, where its calories came from, and how to change the amount. */
function Portion({ item, index, disabled, onChange }: PortionProps) {
  const food = item.foodId ? foodById(item.foodId) : null;
  const grams = parseGrams(item.grams);
  const choices = sizeChoices(item);
  const assumed = [
    item.source === 'manual' ? null : portionText(item),
    item.source === 'manual' ? null : grams === null ? 'grams pata nahi' : `${grams} g`,
    food ? `${SOURCE_LABEL.table}: ${food.name}` : SOURCE_LABEL[item.source],
  ];

  return (
    <>
      <AppText testID={`item-portion-${index}`} variant="caption" tone="text2">
        {assumed.filter(Boolean).join(' · ')}
      </AppText>
      {choices.length > 0 && (
        <View style={styles.sizes}>
          {choices.map((choice) => (
            <Chip
              key={choice.size}
              testID={`item-size-${index}-${choice.size}`}
              label={SIZE_LABEL[choice.size]}
              selected={isChosen(item, choice)}
              disabled={disabled}
              onPress={() => onChange(pickSize(item, choice))}
            />
          ))}
          {hasGrams(item) && (
            <View style={styles.grams}>
              <View style={styles.name}>
                <Input
                  testID={`item-grams-${index}`}
                  accessibilityLabel={`${item.name || 'item'} grams`}
                  value={item.grams}
                  onChangeText={(text) => onChange(setGrams(item, text))}
                  editable={!disabled}
                  keyboardType="number-pad"
                  maxLength={5}
                  placeholder="grams"
                />
              </View>
              <AppText variant="label" tone="text2">
                g
              </AppText>
            </View>
          )}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  preview: {
    gap: space.sm,
    marginHorizontal: space.xl,
    paddingBottom: space.md,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
  },
  text: { maxHeight: size.multilineMax },
  item: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 2 },
  calories: { flex: 1 },
  // Wraps, so a narrow phone or large text moves the grams box down rather than squeezing it.
  sizes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  grams: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    flexGrow: 1,
    flexBasis: size.multilineMax,
  },
  line: { flexDirection: 'row' },
  // Banner brings its own side margin, for lists; the preview already has one.
  banner: { marginHorizontal: -space.xl },
});
