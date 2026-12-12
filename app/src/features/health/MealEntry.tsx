import { uuid } from 'expo';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner, type BannerTone } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { AiError, AiOfflineError, callAi } from '@/lib/ai';
import { failureText } from '@/lib/errors';
import { color, size, space, stroke } from '@/theme/theme';

import { parseCalories } from './logic';
import { useAddMeal, type NewMeal } from './queries';
import {
  cleanDescription,
  DESCRIPTION_MAX,
  MAX_MEAL_CALORIES,
  validateMealEstimate,
  type MealEstimate,
} from './validators';

const NO_FOOD = 'Khana samajh nahi aaya. Thoda detail likho, ya calories khud likho.';
const UNEXPECTED = 'Kuch galat ho gaya. Phir try karo.';
const MANUAL_HINT = 'Calories khud bhi likh sakte ho.';

/** What the AI proposes; the id is fixed here so that a retried Confirm cannot save twice. */
type Preview = MealEstimate & { id: string; description: string };

/**
 * Logging a meal: describe it and confirm the AI's estimate, or type the calories yourself.
 * Nothing is saved without a tap on Confirm or Save.
 */
export function MealEntry() {
  const add = useAddMeal();
  const [text, setText] = useState('');
  // null unless the calories are being typed by hand.
  const [manual, setManual] = useState<{ id: string; calories: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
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
        const valid = validateMealEstimate(raw);
        if (!valid) throw new Error('unusable estimate');
        return valid;
      });
      // A late answer must not replace what Prince is doing by then.
      if (mine !== request.current) return;
      if (result) setPreview({ ...result, id: uuid.v4(), description });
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
    setManual({ id: uuid.v4(), calories: '' });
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
    return (
      <View style={styles.box}>
        <View testID="meal-preview" style={styles.preview}>
          <AppText variant="label" tone="text2">
            Estimate (AI ka andaaza). Abhi saved nahi hai.
          </AppText>
          <AppText variant="strong">{preview.description}</AppText>
          {preview.items.map((item, index) => (
            <AppText key={index} tone="text2">
              {`${item.name} · ${item.calories} kcal`}
            </AppText>
          ))}
          <AppText variant="amount" tone="green">
            {`~${preview.total} kcal`}
          </AppText>
        </View>
        {saveError}
        <View style={styles.buttons}>
          <Button
            testID="meal-confirm"
            label={add.isPending ? 'Saving…' : 'Confirm'}
            disabled={add.isPending}
            busy={add.isPending}
            onPress={() =>
              save({
                id: preview.id,
                description: preview.description,
                calories: preview.total,
                estimated: true,
              })
            }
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
              disabled={!description || !calories || add.isPending}
              busy={add.isPending}
              onPress={() => {
                if (!description || !calories) return;
                save({ id: manual.id, description, calories, estimated: false });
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
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xl },
  preview: {
    gap: space.xs,
    marginHorizontal: space.xl,
    paddingBottom: space.md,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.divider,
  },
});
