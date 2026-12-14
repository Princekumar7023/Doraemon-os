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
import { rememberAccount, useLastAccount } from '@/features/accounts/lastAccount';
import { accountOf } from '@/features/accounts/logic';
import { useAccounts } from '@/features/accounts/queries';
import { formatDay } from '@/features/tasks/logic';
import { CATEGORIES } from '@/lib/categories';
import { formatINR } from '@/lib/dates';
import { failureText } from '@/lib/errors';
import { useAmounts } from '@/lib/privacy';
import { pickedDay, pickerValue } from '@/lib/picker';
import { useToday } from '@/lib/useToday';
import { color, space, stroke } from '@/theme/theme';

import { AccountPicker, SplitFields, TagsField } from './EntryExtras';
import { totals, type Transaction } from './logic';
import {
  useAddTransactions,
  useUpdateTransaction,
  type NewEntry,
  type NewTransactions,
  useTransactions,
} from './queries';
import { mainCategory, toSplits, type PartDraft } from './split';
import { addTags, pastTags } from './tags';
import {
  MAX_AMOUNT,
  NOTE_MAX,
  parseAmount,
  validateParsedEntries,
  type Kind,
  type ParsedEntry,
} from './validators';

/** An entry while it is being edited: the amounts are whatever has been typed. */
export type Draft = Omit<NewEntry, 'amount' | 'tags' | 'splits' | 'account_id'> & {
  amount: string;
  /** undefined: not chosen, so the one used last. */
  account_id?: string | null;
  tags: string[];
  /** A tag still being typed; it is saved too. */
  tagText: string;
  splits: PartDraft[] | null;
};

const NO_EXTRAS = { tags: [] as string[], tagText: '', splits: null };

export function toDraft(entry: ParsedEntry): Draft {
  return { ...entry, ...NO_EXTRAS, id: uuid.v4(), amount: String(entry.amount) };
}

export function blankDraft(today: string): Draft {
  return { ...NO_EXTRAS, id: uuid.v4(), kind: 'expense', amount: '', category: 'Other', note: '', date: today };
}

export function savedDraft(row: Transaction): Draft {
  const { id, kind, amount, category, note, occurred_on } = row;
  return {
    id,
    kind,
    amount: String(amount),
    category,
    note: note ?? '',
    date: occurred_on,
    account_id: row.account_id ?? null,
    tags: row.tags ?? [],
    tagText: '',
    splits: row.splits?.map((part) => ({ category: part.category, amount: String(part.amount) })) ?? null,
  };
}

/** `saved` is an entry that is already in the database and is being changed. */
export type EntrySource = NewTransactions['source'] | 'saved';

/** The entry as it would be saved, or null if the amount or the split is not usable. */
function toEntry(draft: Draft, today: string, accountId: string | null): NewEntry | null {
  const amount = parseAmount(draft.amount);
  const splits = draft.splits && amount !== null ? toSplits(amount, draft.kind, draft.splits) : null;
  if (draft.splits && !splits) return null;
  const category = splits ? mainCategory(splits) : draft.category;
  const [entry] = validateParsedEntries([{ ...draft, category, amount }], today);
  if (!entry) return null;
  return { ...entry, id: draft.id, account_id: accountId, tags: addTags(draft.tags, draft.tagText), splits };
}

type Props = {
  initial: Draft[];
  source: EntrySource;
  skipped: number;
  onSaved: () => void;
  onClose: () => void;
};

/**
 * The preview of proposed entries, and the form for adding one by hand or changing a saved one.
 * Saves only on Confirm or Save.
 */
export function EntryEditor({ initial, source, skipped, onSaved, onClose }: Props) {
  const today = useToday();
  const money = useAmounts();
  const add = useAddTransactions();
  const update = useUpdateTransaction();
  const isSaved = source === 'saved';
  const write = isSaved ? update : add;
  const [drafts, setDrafts] = useState(initial);
  const [picking, setPicking] = useState<string | null>(null);
  const accounts = useAccounts().data;
  const lastAccount = useLastAccount();
  const history = useTransactions().data;
  const past = pastTags(history ?? []);
  // A new entry goes where the last one did. Unless the accounts are known it names none (which
  // counts under the default), so that a stale id is never sent.
  const accountFor = (draft: Draft) =>
    draft.account_id !== undefined ? draft.account_id : (accountOf(accounts ?? [], lastAccount)?.id ?? null);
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

  const entries = drafts.map((draft) => toEntry(draft, today, accountFor(draft)));
  const valid = entries.filter((entry) => entry !== null);
  const canSave = drafts.length > 0 && valid.length === drafts.length && !write.isPending;
  const sum = totals(valid);
  // The fields above keep their figures: they are being typed and checked.
  const total = [
    sum.expense > 0 || sum.income === 0 ? `Spend ${money.show(sum.expense)}` : null,
    sum.income > 0 ? `Income ${money.show(sum.income)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const change = (id: string, patch: Partial<Draft>) =>
    setDrafts((current) => current.map((d) => (d.id === id ? { ...d, ...patch } : d)));

  const changeKind = (draft: Draft, kind: Kind) => {
    const names: readonly string[] = CATEGORIES[kind];
    change(draft.id, {
      kind,
      category: names.includes(draft.category) ? draft.category : 'Other',
      splits:
        draft.splits?.map((part) => ({
          ...part,
          category: names.includes(part.category) ? part.category : 'Other',
        })) ?? null,
    });
  };

  const save = () => {
    if (!canSave || saving.current) return;
    if (isSaved && JSON.stringify(drafts) === JSON.stringify(initial)) return onClose();
    saving.current = true;
    const used = valid[valid.length - 1]?.account_id;
    const options = {
      onSuccess: () => {
        if (!isSaved && used) rememberAccount(used);
        onSaved();
      },
      onError: () => {
        saving.current = false;
      },
    };
    if (source === 'saved') update.mutate(valid[0], options);
    else add.mutate({ entries: valid, source }, options);
  };

  const onPicked = (_event: unknown, date: Date) => {
    const day = pickedDay(date);
    if (picking) change(picking, { date: day > today ? today : day });
    setPicking(null);
  };

  const picked = drafts.find((draft) => draft.id === picking);

  return (
    <Screen title={isSaved ? 'Entry badlo' : 'Kharcha'}>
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
            {parseAmount(draft.amount) === null && draft.amount !== '' && (
              <View style={styles.banner}>
                <Banner>{`Amount ₹0.01 se ${formatINR(MAX_AMOUNT)} ke beech likho.`}</Banner>
              </View>
            )}

            {/* A split entry takes its categories from its parts. */}
            {!draft.splits && (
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
            )}
            <SplitFields
              index={index}
              kind={draft.kind}
              category={draft.category}
              amount={draft.amount}
              parts={draft.splits}
              onChange={(splits) => change(draft.id, { splits })}
            />
            <AccountPicker
              index={index}
              accounts={accounts ?? []}
              selected={accountOf(accounts ?? [], accountFor(draft))?.id}
              onSelect={(account_id) => change(draft.id, { account_id })}
            />

            <Input
              testID={`entry-note-${index}`}
              accessibilityLabel="Note"
              value={draft.note}
              onChangeText={(note) => change(draft.id, { note })}
              maxLength={NOTE_MAX}
              placeholder="Note (optional)"
            />
            <TagsField
              index={index}
              tags={draft.tags}
              typed={draft.tagText}
              past={past}
              onChange={(tags, tagText) => change(draft.id, { tags, tagText })}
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
            value={pickerValue(picked.date)}
            maximumDate={pickerValue(today)}
            onValueChange={onPicked}
            onDismiss={() => setPicking(null)}
          />
        )}

        {!isSaved && (
          <View style={styles.total}>
            <AppText tone="text2">Total</AppText>
            <AppText testID="preview-total" variant="amount" style={styles.sum} accessibilityLabel={money.spoken(total)}>
              {total}
            </AppText>
          </View>
        )}

        {write.isError && (
          <View style={styles.banner}>
            <Banner testID="save-error">
              {failureText(
                write.error,
                'Save nahi hua.',
                `Save nahi hua. Internet check karke ${isSaved ? 'Save' : 'Confirm'} dobara dabao.`,
              )}
            </Banner>
          </View>
        )}

        <Button
          testID="confirm-entries"
          label={
            write.isPending
              ? 'Saving…'
              : isSaved
                ? 'Save'
                : `Confirm ${drafts.length} ${drafts.length === 1 ? 'entry' : 'entries'}`
          }
          disabled={!canSave}
          busy={write.isPending}
          onPress={save}
        />
        <Button testID="cancel-entries" variant="ghost" label="Cancel" onPress={onClose} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.xl, gap: space.md },
  banner: { marginHorizontal: -space.xl },
  entry: {
    gap: space.sm,
    paddingBottom: space.lg,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
  },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  total: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  sum: { flex: 1, textAlign: 'right' },
});
