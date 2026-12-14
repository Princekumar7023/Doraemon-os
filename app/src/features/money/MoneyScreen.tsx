import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { BigNumber } from '@/components/ui/BigNumber';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Enter, useEntering } from '@/components/ui/Enter';
import { EyeIcon, EyeSlashIcon, TargetIcon } from '@/components/ui/icons';
import { Screen } from '@/components/ui/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { AccountForm } from '@/features/accounts/AccountForm';
import type { Account } from '@/features/accounts/logic';
import { AccountsTab } from '@/features/accounts/AccountsTab';
import { useAccounts } from '@/features/accounts/queries';
import { BillForm } from '@/features/bills/BillForm';
import type { Bill } from '@/features/bills/logic';
import { BillsTab } from '@/features/bills/BillsTab';
import { PayBill } from '@/features/bills/PayBill';
import { BudgetsScreen } from '@/features/budgets/BudgetsScreen';
import { monthOf, OVERALL } from '@/features/budgets/logic';
import { limitOf, useBudgets } from '@/features/budgets/queries';
import { formatDay } from '@/features/tasks/logic';
import { failureKind, failureText } from '@/lib/errors';
import { setHideAmounts, useAmounts } from '@/lib/privacy';
import { useToday } from '@/lib/useToday';
import { color, space, stroke } from '@/theme/theme';

import { AddByText } from './AddByText';
import { CategoriesTab } from './CategoriesTab';
import {
  blankDraft,
  EntryEditor,
  savedDraft,
  toDraft,
  type Draft,
  type EntrySource,
} from './EntryEditor';
import { EntryRow } from './EntryRow';
import { groupByDay, monthTotals, totals, type Transaction } from './logic';
import { MerchantsTab } from './MerchantsTab';
import { MonthSwitcher } from './MonthSwitcher';
import { useDeleteTransaction, useTransactions } from './queries';
import { SpendCalendar } from './SpendCalendar';
import { SpendSummary } from './SpendSummary';
import { TagFilter } from './TagFilter';
import { withTag } from './tags';
import { TopExpenses } from './TopExpenses';
import { TrendsTab } from './TrendsTab';

type Editing = { drafts: Draft[]; source: EntrySource; skipped: number };

const TABS = [
  { key: 'transactions', label: 'Transactions' },
  { key: 'categories', label: 'Categories' },
  { key: 'trends', label: 'Trends' },
  { key: 'merchants', label: 'Merchants' },
  { key: 'bills', label: 'Bills' },
  { key: 'accounts', label: 'Accounts' },
] as const;
type Tab = (typeof TABS)[number]['key'];

export function MoneyScreen() {
  const today = useToday();
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const list = useTransactions();
  const remove = useDeleteTransaction();
  const budgets = useBudgets();
  // Read now, so that the add form and the Accounts tab have them when they open.
  useAccounts();
  const money = useAmounts();
  const entering = useEntering(list.data !== undefined);
  const [tab, setTab] = useState<Tab>('transactions');
  // null follows the current month, so a new month is shown as it starts.
  const [picked, setPicked] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const closePlanning = useCallback(() => setPlanning(false), []);
  const [tagPicked, setTag] = useState<string | null>(null);
  // Kept here, so that they are still open after an entry has been changed.
  const [merchant, setMerchant] = useState<string | null>(null);
  const [calendarDay, setCalendarDay] = useState<string | null>(null);
  // Set while an account is being added (null) or changed.
  const [account, setAccount] = useState<{ account: Account | null } | null>(null);
  const closeAccount = useCallback(() => setAccount(null), []);
  const [bill, setBill] = useState<{ bill: Bill | null } | null>(null);
  const closeBill = useCallback(() => setBill(null), []);
  const [paying, setPaying] = useState<Bill | null>(null);
  const closePaying = useCallback(() => setPaying(null), []);

  // "?add=1" opens a blank entry, as Home's "Add Expense" does; an open editor is left alone.
  const router = useRouter();
  const { add } = useLocalSearchParams<{ add?: string }>();
  useEffect(() => {
    if (add !== '1') return;
    router.setParams({ add: undefined });
    setEditing((open) => open ?? { drafts: [blankDraft(today)], source: 'manual', skipped: 0 });
  }, [add, today, router]);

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

  if (planning) return <BudgetsScreen onClose={closePlanning} />;
  if (account) return <AccountForm account={account.account} onClose={closeAccount} />;
  if (bill) return <BillForm bill={bill.bill} onClose={closeBill} />;
  if (paying) return <PayBill bill={paying} onClose={closePaying} />;

  const rows = list.data;
  const current = monthOf(today);
  const month = picked ?? current;
  const sums = rows && monthTotals(rows, month);
  const day = rows && totals(rows.filter((row) => row.occurred_on === today));
  const monthRows = rows?.filter((row) => monthOf(row.occurred_on) === month);
  // A tag whose last entry has gone no longer narrows anything.
  const tag = tagPicked && rows?.some((row) => row.tags?.includes(tagPicked)) ? tagPicked : null;
  const listed = tag && monthRows ? withTag(monthRows, tag) : monthRows;
  // These tabs follow the chosen month; the others are about now.
  const monthly = tab !== 'accounts' && tab !== 'bills';
  // The ring arrives once both have answered, so it fills with its real figures.
  const settling = (!rows && !list.isError) || (!budgets.data && !budgets.isError);

  const confirmDelete = (row: Transaction) =>
    Alert.alert('Delete entry?', `${row.note || row.category} · ${money.show(row.amount)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(row) },
    ]);

  const editRow = (row: Transaction) => setEditing({ drafts: [savedDraft(row)], source: 'saved', skipped: 0 });
  // The same line as in Transactions, for the lists inside Merchants and the calendar.
  const renderEntry = (row: Transaction) => (
    <EntryRow key={row.id} row={row} onEdit={() => editRow(row)} onDelete={() => confirmDelete(row)} />
  );

  const loadFailed = (
    <EmptyState
      mascot="sleepy"
      title="Entries load nahi hui."
      action={
        <Button testID="money-retry" variant="ghost" label="Phir try karo" onPress={() => void list.refetch()} />
      }
    />
  );

  // Scrolls with the list, so large font sizes and the keyboard never squeeze the entries out.
  const header = (
    <View>
      {monthly && (
        <MonthSwitcher
          month={month}
          today={today}
          onChange={(next) => setPicked(next >= current ? null : next)}
        />
      )}
      {!monthly ? null : settling ? (
        <Skeleton testID="summary-loading" />
      ) : (
        <SpendSummary
          month={month}
          today={today}
          spent={sums?.expense}
          income={sums?.income}
          limit={limitOf(budgets.data, OVERALL)}
          budgetKnown={budgets.data !== undefined}
        />
      )}
      {budgets.isError && (
        <View style={styles.budgetError}>
          <Banner testID="budget-error" tone={failureKind(budgets.error) === 'network' ? 'offline' : 'warning'}>
            {failureText(budgets.error, 'Budget load nahi hua.', 'Net nahi hai. Budget load nahi hua.')}
          </Banner>
          <Button testID="budget-retry" variant="ghost" label="Budget phir load karo" onPress={() => void budgets.refetch()} />
        </View>
      )}

      <View style={styles.actions}>
        <Button
          testID="toggle-hide"
          variant="ghost"
          icon={money.hidden ? EyeIcon : EyeSlashIcon}
          label={money.hidden ? 'Amount dikhao' : 'Amount chhupao'}
          accessibilityLabel={money.hidden ? 'Amount dikhao' : 'Amount chhupao'}
          onPress={() => setHideAmounts(!money.hidden)}
        />
        <Button
          testID="open-budgets"
          variant="ghost"
          icon={TargetIcon}
          label="Budget aur bachat"
          onPress={() => setPlanning(true)}
        />
      </View>

      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map(({ key, label }) => (
          <Chip
            key={key}
            testID={`tab-${key}`}
            accessibilityRole="tab"
            label={label}
            selected={tab === key}
            onPress={() => setTab(key)}
          />
        ))}
      </View>

      {/* Kept mounted on the other tabs, so an answer on its way from the AI is not lost. */}
      <View style={tab !== 'transactions' && styles.away}>
        {month === current && (
          <View testID="total-today" style={styles.hero}>
            <AppText variant="label" tone="text2">
              Aaj ka kharch
            </AppText>
            <BigNumber
              value={day?.expense}
              format={money.show}
              say={money.say}
              tone="pink"
            />
          </View>
        )}
        <View style={styles.month}>
          <Total testID="total-net" label="Bacha (kamai − kharch)" value={sums?.net} />
        </View>

        <AddByText
          text={text}
          onChangeText={setText}
          onParsed={(entries, skipped) =>
            setEditing({ drafts: entries.map(toDraft), source: 'ai', skipped })
          }
          onManual={() => setEditing({ drafts: [blankDraft(today)], source: 'manual', skipped: 0 })}
        />
      </View>

      {tab === 'transactions' && rows && monthRows && (
        <TagFilter rows={rows} monthRows={monthRows} tag={tag} onChange={setTag} />
      )}

      {monthly && tab !== 'transactions' && !rows && (list.isError ? loadFailed : <Skeleton testID="money-loading" />)}
      {tab === 'bills' && (
        <BillsTab today={today} onEdit={(picked) => setBill({ bill: picked })} onPay={setPaying} />
      )}
      {tab === 'accounts' && (
        <AccountsTab
          rows={rows}
          rowsFailed={list.isError}
          onRetryRows={() => void list.refetch()}
          onEdit={(picked) => setAccount({ account: picked })}
        />
      )}
      {tab === 'categories' && rows && (
        <CategoriesTab rows={rows} month={month} budgets={budgets.data} today={today} />
      )}
      {tab === 'trends' && rows && (
        <>
          <TrendsTab rows={rows} month={month} today={today} />
          <TopExpenses rows={rows} month={month} />
          <SpendCalendar
            rows={rows}
            month={month}
            today={today}
            selected={calendarDay}
            onSelect={setCalendarDay}
            renderEntry={renderEntry}
          />
        </>
      )}
      {tab === 'merchants' && rows && (
        <MerchantsTab rows={rows} month={month} open={merchant} onOpen={setMerchant} renderEntry={renderEntry} />
      )}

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
        sections={tab === 'transactions' && listed ? groupByDay(listed) : []}
        keyExtractor={(row) => row.id}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching}
            onRefresh={() => void list.refetch()}
            colors={[color.gold]}
            progressBackgroundColor={color.raised}
          />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={
          tab !== 'transactions' ? undefined : rows ? (
            <EmptyState
              mascot="happy"
              title={month === current ? 'Abhi koi entry nahi hai.' : 'Is mahine koi entry nahi thi.'}
            />
          ) : list.isError ? (
            loadFailed
          ) : (
            <Skeleton testID="money-loading" />
          )
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.dayHeader}>
            <AppText variant="label" tone="text2">
              {section.day === today ? 'Today' : dayLabel(section.day, today)}
            </AppText>
            <DayTotals expense={section.expense} income={section.income} />
          </View>
        )}
        renderItem={({ item, index }) => (
          <Enter index={index} entering={entering}>
            <EntryRow
              row={item}
              onEdit={() => editRow(item)}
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

type TotalProps = { testID: string; label: string; value: number | undefined };

function Total({ testID, label, value }: TotalProps) {
  const money = useAmounts();
  return (
    <View testID={testID} style={styles.total}>
      <AppText variant="label" tone="text2" style={styles.fill}>
        {label}
      </AppText>
      <BigNumber variant="amount" value={value} format={money.show} say={money.say} tone="text" />
    </View>
  );
}

/** What went out and came in on one day. */
function DayTotals({ expense, income }: { expense: number; income: number }) {
  const money = useAmounts();
  const shown = [
    expense > 0 ? `Spent ${money.show(expense)}` : null,
    income > 0 ? `Got ${money.show(income)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <AppText variant="caption" tone="text2" accessibilityLabel={money.spoken(shown)}>
      {shown}
    </AppText>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingBottom: space.xl },
  away: { display: 'none' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm, padding: space.md },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl },
  budgetError: { paddingTop: space.sm, gap: space.sm, alignItems: 'center' },
  hero: { paddingHorizontal: space.xl, paddingTop: space.md },
  month: { paddingHorizontal: space.xl, paddingBottom: space.md },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.xs,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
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
