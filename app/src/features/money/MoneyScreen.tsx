import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  SectionList,
  Text,
  View,
} from 'react-native';

import { formatDay } from '@/features/tasks/logic';
import { formatINR } from '@/lib/dates';
import { useToday } from '@/lib/useToday';

import { AddByText } from './AddByText';
import { blankDraft, EntryEditor, toDraft, type Draft } from './EntryEditor';
import { groupByDay, monthTotals, totals, type Transaction } from './logic';
import { useDeleteTransaction, useTransactions, type NewTransactions } from './queries';

type Editing = { drafts: Draft[]; source: NewTransactions['source']; skipped: number };

export function MoneyScreen() {
  const today = useToday();
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const list = useTransactions();
  const remove = useDeleteTransaction();

  const close = useCallback(() => setEditing(null), []);
  const saved = () => {
    // The text has been turned into entries; adding by hand leaves it alone.
    if (editing?.source === 'ai') setText('');
    close();
  };

  if (editing) {
    return (
      <EntryEditor
        initial={editing.drafts}
        source={editing.source}
        skipped={editing.skipped}
        onSaved={saved}
        onClose={close}
      />
    );
  }

  const rows = list.data;
  const month = rows && monthTotals(rows, today.slice(0, 7));
  const day = rows && totals(rows.filter((row) => row.occurred_on === today));
  const money = (n: number | undefined) => formatINR(n ?? Number.NaN);

  const confirmDelete = (row: Transaction) =>
    Alert.alert('Delete entry?', `${row.note || row.category} · ${formatINR(row.amount)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(row) },
    ]);

  return (
    <View className="flex-1 bg-white">
      <View className="flex-row flex-wrap px-4 pt-3">
        <Total testID="total-today" label="Spent today" value={money(day?.expense)} />
        <Total testID="total-spent" label="Spent this month" value={money(month?.expense)} />
        <Total testID="total-income" label="Income this month" value={money(month?.income)} />
        <Total testID="total-net" label="Net this month" value={money(month?.net)} />
      </View>

      <AddByText
        text={text}
        onChangeText={setText}
        onParsed={(entries, skipped) =>
          setEditing({ drafts: entries.map(toDraft), source: 'ai', skipped })
        }
        onManual={() => setEditing({ drafts: [blankDraft(today)], source: 'manual', skipped: 0 })}
      />

      {remove.isError && (
        <Text className="bg-red-50 px-4 py-2 text-red-700">
          Could not delete. Check your internet.
        </Text>
      )}
      {list.isError && rows && (
        <Text className="bg-amber-50 px-4 py-2 text-amber-800">
          Could not refresh. Pull down to try again.
        </Text>
      )}

      {rows ? (
        <SectionList
          sections={groupByDay(rows)}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />
          }
          ListEmptyComponent={
            <Text className="px-4 py-10 text-center text-slate-500">No money entries yet.</Text>
          }
          renderSectionHeader={({ section }) => (
            <View className="flex-row justify-between bg-slate-100 px-4 py-2">
              <Text className="font-semibold text-slate-700">
                {section.day === today ? 'Today' : dayLabel(section.day, today)}
              </Text>
              <Text className="text-slate-600">
                {[
                  section.expense > 0 ? `Spent ${formatINR(section.expense)}` : null,
                  section.income > 0 ? `Got ${formatINR(section.income)}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          )}
          renderItem={({ item }) => <Row row={item} onDelete={() => confirmDelete(item)} />}
        />
      ) : (
        <View className="flex-1 items-center justify-center px-6">
          {list.isError ? (
            <>
              <Text className="mb-4 text-slate-600">Could not load your entries.</Text>
              <Pressable
                testID="money-retry"
                accessibilityRole="button"
                onPress={() => void list.refetch()}
                className="rounded-lg border border-blue-600 px-5 py-2">
                <Text className="font-semibold text-blue-600">Try again</Text>
              </Pressable>
            </>
          ) : (
            <ActivityIndicator testID="money-loading" size="large" />
          )}
        </View>
      )}
    </View>
  );
}

/** "30 Nov", with the year only when it is not this one. */
function dayLabel(day: string, today: string): string {
  const label = formatDay(day);
  return day.slice(0, 4) === today.slice(0, 4) ? label.slice(0, -5) : label;
}

function Total({ testID, label, value }: { testID: string; label: string; value: string }) {
  return (
    <View testID={testID} className="mb-3 w-1/2">
      <Text className="text-xs text-slate-500">{label}</Text>
      <Text className="text-lg font-semibold text-slate-900">{value}</Text>
    </View>
  );
}

function Row({ row, onDelete }: { row: Transaction; onDelete: () => void }) {
  const income = row.kind === 'income';
  return (
    <View className="flex-row items-center border-b border-slate-100 px-4 py-3">
      <View className="flex-1 pr-2">
        <Text className="text-base text-slate-900">{row.note || row.category}</Text>
        <Text className="text-sm text-slate-500">{row.category}</Text>
      </View>
      <Text className={`text-base font-semibold ${income ? 'text-green-700' : 'text-slate-900'}`}>
        {`${income ? '+' : '-'}${formatINR(row.amount)}`}
      </Text>
      <Pressable
        testID={`delete-${row.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Delete ${row.note || row.category}`}
        onPress={onDelete}
        className="py-1 pl-3">
        <Text className="text-sm text-red-600">Delete</Text>
      </Pressable>
    </View>
  );
}
