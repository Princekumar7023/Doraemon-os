import { uuid } from 'expo';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner, type BannerTone } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { AiError, AiOfflineError, callAi } from '@/lib/ai';
import { failureText } from '@/lib/errors';
import { size, space } from '@/theme/theme';

import { parseCalories } from './logic';
import {
  checkItems,
  isEstimate,
  knownMacros,
  MACRO_KEYS,
  MAX_ITEM_MACRO,
  mealMacros,
  parseMacro,
  parseMeal,
  savedItems,
  type MacroKey,
} from './meal';
import { MealPreview, toMealDraft, type Draft } from './MealPreview';
import { useAddMeal, type NewMeal } from './queries';
import { cleanDescription, DESCRIPTION_MAX, MAX_MEAL_CALORIES } from './validators';

const NO_FOOD = 'Khana samajh nahi aaya. Thoda detail likho, ya calories khud likho.';
const UNEXPECTED = 'Kuch galat ho gaya. Phir try karo.';
const MANUAL_HINT = 'Calories khud bhi likh sakte ho.';
const MACRO_LABEL: Record<MacroKey, string> = {
  protein_g: 'Protein (g)',
  carbs_g: 'Carbs (g)',
  fat_g: 'Fat (g)',
  fibre_g: 'Fibre (g)',
};
type Typed = Partial<Record<MacroKey, string>>;

/**
 * Logging a meal: describe it, check what the app worked out, and confirm; or type the calories
 * yourself. The AI only splits the text into items. Nothing is saved without Confirm or Save.
 */
export function MealEntry() {
  const add = useAddMeal();
  const [text, setText] = useState('');
  // null unless the calories are being typed by hand.
  const [manual, setManual] = useState<{ id: string; calories: string; macros: Typed } | null>(null);
  const [preview, setPreview] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: BannerTone } | null>(null);
  // Refs are set before React re-renders, so a second tap is ignored.
  const request = useRef(0);
  const running = useRef(false);
  const saving = useRef(false);

  const description = cleanDescription(text);

  const estimate = async () => {
    if (!description || running.current) return;
    running.current = true;
    const mine = ++request.current;
    setBusy(true);
    setMessage(null);
    add.reset();
    try {
      const result = await callAi('estimate_meal', { text: description }, (raw) => {
        const items = (raw as { items?: unknown } | null)?.items;
        if (Array.isArray(items) && items.length === 0) return null;
        const parsed = parseMeal(raw);
        if (!parsed) throw new Error('unusable estimate');
        return parsed;
      });
      // A late answer must not replace what Prince is doing by then.
      if (mine !== request.current) return;
      if (result) setPreview(toMealDraft(uuid.v4(), description, result));
      else setMessage({ text: NO_FOOD, tone: 'warning' });
    } catch (error) {
      if (mine !== request.current) return;
      setMessage({
        text: error instanceof AiError ? `${error.message} ${MANUAL_HINT}` : UNEXPECTED,
        tone: error instanceof AiOfflineError ? 'offline' : 'warning',
      });
    } finally {
      if (mine === request.current) {
        running.current = false;
        setBusy(false);
      }
    }
  };

  const typeCalories = () => {
    request.current++;
    running.current = false;
    setBusy(false);
    setMessage(null);
    add.reset();
    setManual({ id: uuid.v4(), calories: '', macros: {} });
  };

  /** Back to the text box; what was typed stays. */
  const cancel = () => {
    add.reset();
    setPreview(null);
    setManual(null);
  };

  const save = (meal: NewMeal) => {
    if (saving.current) return;
    saving.current = true;
    add.mutate(meal, {
      onSuccess: () => {
        setText('');
        setPreview(null);
        setManual(null);
      },
      onSettled: () => {
        saving.current = false;
      },
    });
  };

  const saveError = add.isError && (
    <Banner testID="meal-save-error">
      {failureText(
        add.error,
        'Save nahi hua. Jo likha woh safe hai.',
        'Save nahi hua. Jo likha woh safe hai; internet check karke dobara dabao.',
      )}
    </Banner>
  );

  if (preview) {
    const checked = checkItems(preview.items);
    const eaten = cleanDescription(preview.description);
    return (
      <View style={styles.box}>
        <MealPreview draft={preview} onChange={setPreview} disabled={add.isPending} />
        {saveError}
        <View style={styles.buttons}>
          <Button
            testID="meal-confirm"
            label={add.isPending ? 'Saving…' : 'Confirm'}
            disabled={!checked || !eaten || add.isPending}
            busy={add.isPending}
            onPress={() => {
              if (!checked || !eaten) return;
              save({
                id: preview.id,
                description: eaten,
                calories: checked.total,
                estimated: isEstimate(preview.items),
                items: savedItems(preview.items),
                ...knownMacros(mealMacros(preview.items)),
              });
            }}
            style={styles.fill}
          />
          <Button
            testID="meal-cancel"
            variant="ghost"
            label="Cancel"
            disabled={add.isPending}
            onPress={cancel}
          />
        </View>
      </View>
    );
  }

  const calories = manual && parseCalories(manual.calories);
  // Optional: left empty they stay unknown; a figure that makes no sense blocks Save.
  const macros = Object.fromEntries(MACRO_KEYS.map((key) => [key, parseMacro(manual?.macros[key] ?? '')])) as Record<
    MacroKey,
    number | null | undefined
  >;
  const badMacro = MACRO_KEYS.some((key) => macros[key] === undefined);

  return (
    <View style={styles.box}>
      <View style={styles.field}>
        <Input
          testID="meal-text"
          accessibilityLabel="What did you eat"
          value={text}
          onChangeText={setText}
          editable={!busy && !add.isPending}
          multiline
          maxLength={DESCRIPTION_MAX}
          placeholder="Kya khaya? 2 roti, dal, chawal"
          style={styles.text}
        />
      </View>
      {manual && (
        <View style={styles.field}>
          <Input
            testID="meal-calories"
            accessibilityLabel="Calories"
            variant="amount"
            value={manual.calories}
            onChangeText={(value) => setManual({ ...manual, calories: value })}
            editable={!add.isPending}
            keyboardType="number-pad"
            maxLength={6}
            autoFocus
            placeholder="Calories (kcal)"
          />
        </View>
      )}
      {manual && (
        <View style={styles.macros}>
          {MACRO_KEYS.map((key) => (
            <View key={key} style={styles.macro}>
              <AppText variant="caption" tone="text2">
                {MACRO_LABEL[key]}
              </AppText>
              <Input
                testID={`meal-${key}`}
                accessibilityLabel={`${MACRO_LABEL[key]}, optional`}
                value={manual.macros[key] ?? ''}
                onChangeText={(value) => setManual({ ...manual, macros: { ...manual.macros, [key]: value } })}
                editable={!add.isPending}
                keyboardType="decimal-pad"
                maxLength={5}
                placeholder="optional"
              />
            </View>
          ))}
        </View>
      )}
      {manual && badMacro && (
        <Banner>{`Protein, carbs, fat aur fibre 0 se ${MAX_ITEM_MACRO} g tak likho, ya khali chhodo.`}</Banner>
      )}
      {manual && calories === null && manual.calories !== '' && (
        <Banner>{`Calories 1 se ${MAX_MEAL_CALORIES} ke beech likho.`}</Banner>
      )}
      {message && (
        <Banner testID="meal-message" tone={message.tone}>
          {message.text}
        </Banner>
      )}
      {saveError}
      <View style={styles.buttons}>
        {manual ? (
          <>
            <Button
              testID="meal-save"
              label={add.isPending ? 'Saving…' : 'Save meal'}
              disabled={!description || !calories || badMacro || add.isPending}
              busy={add.isPending}
              onPress={() => {
                if (!description || !calories || badMacro) return;
                const typed = knownMacros({
                  protein_g: macros.protein_g ?? null,
                  carbs_g: macros.carbs_g ?? null,
                  fat_g: macros.fat_g ?? null,
                  fibre_g: macros.fibre_g ?? null,
                });
                save({ id: manual.id, description, calories, estimated: false, ...typed });
              }}
              style={styles.fill}
            />
            <Button
              testID="meal-cancel"
              variant="ghost"
              label="Cancel"
              disabled={add.isPending}
              onPress={cancel}
            />
          </>
        ) : (
          <>
            <Button
              testID="meal-estimate"
              label={busy ? 'Soch raha hoon…' : 'Estimate'}
              disabled={!description || busy}
              busy={busy}
              onPress={() => void estimate()}
              style={styles.fill}
            />
            <Button testID="meal-manual" variant="ghost" label="Khud likho" onPress={typeCalories} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  box: { gap: space.sm },
  field: { paddingHorizontal: space.xl },
  text: { maxHeight: size.multilineMax },
  macros: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.xl },
  macro: { flexGrow: 1, flexBasis: size.statMin, gap: space.xs },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xl },
});
