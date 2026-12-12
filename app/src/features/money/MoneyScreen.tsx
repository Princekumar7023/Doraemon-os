import { useCallback, useState } from 'react';
import { Alert, RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { AppText, type TextTone } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { IconButton } from '@/components/ui/IconButton';
import { TrashIcon } from '@/components/ui/icons';
import { Row } from '@/components/ui/Row';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatDay } from '@/features/tasks/logic';
import { formatINR } from '@/lib/dates';
import { failureKind, failureText } from '@/lib/errors';
import { useToday } from '@/lib/useToday';
import { color, space, stroke } from '@/theme/theme';

import { AddByText } from './AddByText';
import {
  blankDraft,
  EntryEditor,
  savedDraft,
  toDraft,
  type Draft,
  type EntrySource,
} from './EntryEditor';
import { groupByDay, monthTotals, totals, type Transaction } from './logic';
import { useDeleteTransaction, useTransactions } from './queries';

type Editing = { drafts: Draft[]; source: EntrySource; skipped: number };

export function MoneyScreen() {
  const today = useToday();
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const list = useTransactions();
  const remove = useDeleteTransaction();
  const entering = useEntering(list.data !== undefined);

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

  const confirmDelete = (row: Transaction) =>
    Alert.alert('Delete entry?', `${row.note || row.category} · ${formatINR(row.amount)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(row) },
    ]);

  // Scrolls with the list, so large font sizes and the keyboard never squeeze the entries out.
  const header = (
    <View>
      <View testID="total-today" style={styles.hero}>
        <AppText variant="label" tone="text2">
          Aaj ka kharch
        </AppText>
        <BigNumber value={day?.expense} format={formatINR} tone="pink" />
      </View>
      <View style={styles.month}>
        <Total testID="total-spent" label="Is mahine kharch" value={month?.expense} tone="pink" />
        <Total testID="total-income" label="Is mahine kamai" value={month?.income} tone="green" />
        <Total testID="total-net" label="Is mahine bacha" value={month?.net} tone="text" />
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
        <Banner>
          {failureText(remove.error, 'Delete nahi hua.', 'Delete nahi hua. Internet check karo.')}
        </Banner>
      )}
      {list.isError && rows && (
        <Banner tone={failureKind(list.error) === 'network' ? 'offline' : 'warning'}>
          Refresh nahi hua. Neeche kheench ke dobara try karo.
        </Banner>
      )}
    </View>
  );

  return (
    <Screen title="Kharcha">
      <SectionList
        sections={rows ? groupByDay(rows) : []}
        keyExtractor={(row) => row.id}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching}
            onRefresh={() => void list.refetch()}
            colors={[color.yellow]}
            progressBackgroundColor={color.higher}
          />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={
          rows ? (
            <EmptyState mascot="happy" title="Abhi koi entry nahi hai." />
          ) : list.isError ? (
            <EmptyState
              mascot="sleepy"
              title="Entries load nahi hui."
              action={
                <Button
                  testID="money-retry"
                  variant="ghost"
                  label="Phir try karo"
                  onPress={() => void list.refetch()}
                />
              }
            />
          ) : (
            <Skeleton testID="money-loading" />
          )
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.dayHeader}>
            <AppText variant="label" tone="text2">
              {section.day === today ? 'Today' : dayLabel(section.day, today)}
            </AppText>
            <AppText variant="caption" tone="text2">
              {[
                section.expense > 0 ? `Spent ${formatINR(section.expense)}` : null,
                section.income > 0 ? `Got ${formatINR(section.income)}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </View>
        )}
        renderItem={({ item, index }) => (
          <Enter index={index} entering={entering}>
            <EntryRow
              row={item}
              onEdit={() => setEditing({ drafts: [savedDraft(item)], source: 'saved', skipped: 0 })}
              onDelete={() => confirmDelete(item)}
            />
          </Enter>
        )}
      />
    </Screen>
  );
}

/** "30 Nov", with the year only when it is not this one. */
function dayLabel(day: string, today: string): string {
  const label = formatDay(day);
  return day.slice(0, 4) === today.slice(0, 4) ? label.slice(0, -5) : label;
}

type TotalProps = { testID: string; label: string; value: number | undefined; tone: TextTone };

function Total({ testID, label, value, tone }: TotalProps) {
  return (
    <View testID={testID} style={styles.total}>
      <AppText variant="label" tone="text2" style={styles.fill}>
        {label}
      </AppText>
      <BigNumber variant="amount" value={value} format={formatINR} tone={tone} />
    </View>
  );
}

type EntryRowProps = { row: Transaction; onEdit: () => void; onDelete: () => void };

function EntryRow({ row, onEdit, onDelete }: EntryRowProps) {
  const income = row.kind === 'income';
  return (
    <Row
      testID={`edit-${row.id}`}
      onPress={onEdit}
      trailing={
        <IconButton
          testID={`delete-${row.id}`}
          icon={TrashIcon}
          label={`Delete ${row.note || row.category}`}
          onPress={onDelete}
        />
      }>
      <View style={styles.fill}>
        <AppText variant="strong">{row.note || row.category}</AppText>
        <AppText variant="caption" tone="text2">
          {row.category}
        </AppText>
      </View>
      <AppText variant="amount" tone={income ? 'green' : 'pink'}>
        {`${income ? '+' : '-'}${formatINR(row.amount)}`}
      </AppText>
    </Row>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingBottom: space.xl },
  hero: { paddingHorizontal: space.xl, paddingTop: space.sm },
  month: { paddingHorizontal: space.xl, paddingBottom: space.md },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.xs,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.divider,
  },
  dayHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.xs,
  },
});
