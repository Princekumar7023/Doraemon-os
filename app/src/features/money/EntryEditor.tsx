import DateTimePicker from '@expo/ui/community/datetime-picker';
import { uuid } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { Screen } from '@/components/ui/Screen';
import { formatDay } from '@/features/tasks/logic';
import { CATEGORIES } from '@/lib/categories';
import { formatINR } from '@/lib/dates';
import { failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, space, stroke } from '@/theme/theme';

import { totals } from './logic';
import { useAddTransactions, type NewEntry, type NewTransactions } from './queries';
import {
  MAX_AMOUNT,
  NOTE_MAX,
  parseAmount,
  validateParsedEntries,
  type Kind,
  type ParsedEntry,
} from './validators';

/** An entry while it is being edited: the amount is whatever has been typed. */
export type Draft = Omit<NewEntry, 'amount'> & { amount: string };

export function toDraft(entry: ParsedEntry): Draft {
  return { ...entry, id: uuid.v4(), amount: String(entry.amount) };
}

export function blankDraft(today: string): Draft {
  return { id: uuid.v4(), kind: 'expense', amount: '', category: 'Other', note: '', date: today };
}

/** The entry as it would be saved, or null if the amount is not usable. */
function toEntry(draft: Draft, today: string): NewEntry | null {
  const amount = parseAmount(draft.amount);
  const [entry] = validateParsedEntries([{ ...draft, amount }], today);
  return entry ? { ...entry, id: draft.id } : null;
}

type Props = {
  initial: Draft[];
  source: NewTransactions['source'];
  skipped: number;
  onSaved: () => void;
  onClose: () => void;
};

/** The preview of proposed entries, and the form for adding one by hand. Saves only on Confirm. */
export function EntryEditor({ initial, source, skipped, onSaved, onClose }: Props) {
  const today = useToday();
  const add = useAddTransactions();
  const [drafts, setDrafts] = useState(initial);
  const [picking, setPicking] = useState<string | null>(null);
  // Set before React re-renders, so a second tap on Confirm is ignored.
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

  const entries = drafts.map((draft) => toEntry(draft, today));
  const valid = entries.filter((entry) => entry !== null);
  const canSave = drafts.length > 0 && valid.length === drafts.length && !add.isPending;
  const sum = totals(valid);

  const change = (id: string, patch: Partial<Draft>) =>
    setDrafts((current) => current.map((d) => (d.id === id ? { ...d, ...patch } : d)));

  const changeKind = (draft: Draft, kind: Kind) => {
    const names: readonly string[] = CATEGORIES[kind];
    change(draft.id, { kind, category: names.includes(draft.category) ? draft.category : 'Other' });
  };

  const save = () => {
    if (!canSave || saving.current) return;
    saving.current = true;
    add.mutate(
      { entries: valid, source },
      {
        onSuccess: onSaved,
        onError: () => {
          saving.current = false;
        },
      },
    );
  };

  const onPicked = (_event: unknown, date: Date) => {
    const two = (n: number) => String(n).padStart(2, '0');
    const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
    if (picking) change(picking, { date: day > today ? today : day });
    setPicking(null);
  };

  const picked = drafts.find((draft) => draft.id === picking);

  return (
    <Screen title="Kharcha">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {source === 'ai' && (
          <View>
            <AppText>{`${drafts.length} ${drafts.length === 1 ? 'entry' : 'entries'} mili. Abhi saved nahi hain.`}</AppText>
            <AppText variant="caption" tone="text2">
              AI suggestion. Check before saving.
            </AppText>
          </View>
        )}
        {skipped > 0 && (
          <View style={styles.banner}>
            <Banner tone="warning">
              {`${skipped} entry use nahi ho payi. Zaroorat ho to haath se add karo.`}
            </Banner>
          </View>
        )}

        {drafts.map((draft, index) => (
          <View key={draft.id} style={styles.entry}>
            <View style={styles.line}>
              {(['expense', 'income'] as const).map((kind) => (
                <Chip
                  key={kind}
                  testID={`entry-kind-${kind}-${index}`}
                  label={kind === 'expense' ? 'Expense' : 'Income'}
                  selected={draft.kind === kind}
                  onPress={() => changeKind(draft, kind)}
                />
              ))}
              <View style={styles.fill} />
              {source === 'ai' && (
                <Button
                  testID={`entry-remove-${index}`}
                  variant="ghost"
                  label="Remove"
                  onPress={() => setDrafts((current) => current.filter((d) => d.id !== draft.id))}
                />
              )}
            </View>

            <Input
              testID={`entry-amount-${index}`}
              accessibilityLabel="Amount in rupees"
              variant="amount"
              value={draft.amount}
              onChangeText={(amount) => change(draft.id, { amount })}
              keyboardType="decimal-pad"
              maxLength={14}
              autoFocus={source === 'manual'}
              placeholder="Amount (₹)"
            />
            {entries[index] === null && draft.amount !== '' && (
              <View style={styles.banner}>
                <Banner>{`Amount ₹0.01 se ${formatINR(MAX_AMOUNT)} ke beech likho.`}</Banner>
              </View>
            )}

            <View style={styles.line}>
              {CATEGORIES[draft.kind].map((category) => (
                <Chip
                  key={category}
                  testID={`entry-category-${category}-${index}`}
                  label={category}
                  selected={draft.category === category}
                  onPress={() => change(draft.id, { category })}
                />
              ))}
            </View>

            <Input
              testID={`entry-note-${index}`}
              accessibilityLabel="Note"
              value={draft.note}
              onChangeText={(note) => change(draft.id, { note })}
              maxLength={NOTE_MAX}
              placeholder="Note (optional)"
            />

            <View style={styles.line}>
              <Button
                testID={`entry-date-${index}`}
                variant="ghost"
                label={formatDay(draft.date)}
                onPress={() => setPicking(draft.id)}
              />
            </View>
          </View>
        ))}

        {picked && (
          <DateTimePicker
            mode="date"
            presentation="dialog"
            // Only the digits matter: they are read back as an India date.
            value={localDate(picked.date)}
            maximumDate={localDate(today)}
            onValueChange={onPicked}
            onDismiss={() => setPicking(null)}
          />
        )}

        <View style={styles.total}>
          <AppText tone="text2">Total</AppText>
          <AppText testID="preview-total" variant="amount" style={styles.sum}>
            {[
              sum.expense > 0 || sum.income === 0 ? `Spend ${formatINR(sum.expense)}` : null,
              sum.income > 0 ? `Income ${formatINR(sum.income)}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>

        {add.isError && (
          <View style={styles.banner}>
            <Banner testID="save-error">
              {failureText(
                add.error,
                'Save nahi hua.',
                'Save nahi hua. Internet check karke Confirm dobara dabao.',
              )}
            </Banner>
          </View>
        )}

        <Button
          testID="confirm-entries"
          label={add.isPending ? 'Saving…' : `Confirm ${drafts.length} ${drafts.length === 1 ? 'entry' : 'entries'}`}
          disabled={!canSave}
          busy={add.isPending}
          onPress={save}
        />
        <Button testID="cancel-entries" variant="ghost" label="Cancel" onPress={onClose} />
      </ScrollView>
    </Screen>
  );
}

function localDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.xl, gap: space.md },
  banner: { marginHorizontal: -space.xl },
  entry: {
    gap: space.sm,
    paddingBottom: space.lg,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.divider,
  },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  total: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  sum: { flex: 1, textAlign: 'right' },
});
