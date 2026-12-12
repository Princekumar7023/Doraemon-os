import DateTimePicker from '@expo/ui/community/datetime-picker';
import { uuid } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { formatDay } from '@/features/tasks/logic';
import { CATEGORIES } from '@/lib/categories';
import { formatINR } from '@/lib/dates';
import { useToday } from '@/lib/useToday';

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
    <ScrollView className="flex-1 bg-white" contentContainerClassName="p-4" keyboardShouldPersistTaps="handled">
      {source === 'ai' && (
        <Text className="mb-3 text-slate-600">AI suggestion. Check before saving.</Text>
      )}
      {skipped > 0 && (
        <Text className="mb-3 text-amber-800">
          {`${skipped} entry use nahi ho payi. Zaroorat ho to haath se add karo.`}
        </Text>
      )}

      {drafts.map((draft, index) => (
        <View key={draft.id} className="mb-4 rounded-lg border border-slate-200 p-3">
          <View className="mb-3 flex-row items-center gap-2">
            {(['expense', 'income'] as const).map((kind) => (
              <Chip
                key={kind}
                testID={`entry-kind-${kind}-${index}`}
                label={kind === 'expense' ? 'Expense' : 'Income'}
                selected={draft.kind === kind}
                onPress={() => changeKind(draft, kind)}
              />
            ))}
            <View className="flex-1" />
            {source === 'ai' && (
              <Pressable
                testID={`entry-remove-${index}`}
                accessibilityRole="button"
                onPress={() => setDrafts((current) => current.filter((d) => d.id !== draft.id))}
                className="py-2 pl-3">
                <Text className="text-sm text-red-600">Remove</Text>
              </Pressable>
            )}
          </View>

          <TextInput
            testID={`entry-amount-${index}`}
            accessibilityLabel="Amount in rupees"
            value={draft.amount}
            onChangeText={(amount) => change(draft.id, { amount })}
            keyboardType="decimal-pad"
            maxLength={14}
            autoFocus={source === 'manual'}
            placeholder="Amount (₹)"
            placeholderTextColor="#94a3b8"
            className="mb-2 rounded-lg border border-slate-300 px-3 py-3 text-lg text-slate-900"
          />
          {entries[index] === null && draft.amount !== '' && (
            <Text className="mb-2 text-red-700">
              {`Enter an amount from ₹0.01 to ${formatINR(MAX_AMOUNT)}.`}
            </Text>
          )}

          <View className="mb-2 flex-row flex-wrap gap-2">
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

          <TextInput
            testID={`entry-note-${index}`}
            accessibilityLabel="Note"
            value={draft.note}
            onChangeText={(note) => change(draft.id, { note })}
            maxLength={NOTE_MAX}
            placeholder="Note (optional)"
            placeholderTextColor="#94a3b8"
            className="mb-2 rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900"
          />

          <Pressable
            testID={`entry-date-${index}`}
            accessibilityRole="button"
            onPress={() => setPicking(draft.id)}
            className="self-start rounded-lg border border-slate-300 px-4 py-2">
            <Text className="text-slate-900">{formatDay(draft.date)}</Text>
          </Pressable>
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

      <Text testID="preview-total" className="mb-3 text-base text-slate-700">
        {[
          sum.expense > 0 || sum.income === 0 ? `Spend ${formatINR(sum.expense)}` : null,
          sum.income > 0 ? `Income ${formatINR(sum.income)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>

      {add.isError && (
        <Text testID="save-error" className="mb-3 text-red-700">
          Could not save. Check your internet and tap Confirm again.
        </Text>
      )}

      <Pressable
        testID="confirm-entries"
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSave }}
        disabled={!canSave}
        onPress={save}
        className={`mb-3 items-center rounded-lg bg-blue-600 py-3 ${canSave ? '' : 'opacity-50'}`}>
        <Text className="text-base font-semibold text-white">
          {add.isPending ? 'Saving…' : 'Confirm'}
        </Text>
      </Pressable>
      <Pressable
        testID="cancel-entries"
        accessibilityRole="button"
        onPress={onClose}
        className="items-center py-3">
        <Text className="text-base text-slate-600">Cancel</Text>
      </Pressable>
    </ScrollView>
  );
}

function localDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

type ChipProps = { testID: string; label: string; selected: boolean; onPress: () => void };

function Chip({ testID, label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`rounded-full border px-3 py-2 ${
        selected ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
      }`}>
      <Text className={selected ? 'font-semibold text-white' : 'text-slate-700'}>{label}</Text>
    </Pressable>
  );
}
