/** Three live figures with their mini bars: tasks left, today's spending, water. */
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CheckCircleIcon, DropIcon, WalletIcon } from '@/components/ui/icons';
import { StatCard } from '@/components/ui/StatCard';
import { OVERALL, percentUsed } from '@/features/budgets/logic';
import { limitOf, useBudgets } from '@/features/budgets/queries';
import { spendWord, usualDaily } from '@/features/daily/logic';
import { DEFAULT_GOALS, sumToday } from '@/features/health/logic';
import { useGoals, useWaterLogs } from '@/features/health/queries';
import { monthTotals } from '@/features/money/logic';
import { useTransactions } from '@/features/money/queries';
import { useTasks } from '@/features/tasks/queries';
import { useAmounts } from '@/lib/privacy';
import { space } from '@/theme/theme';

import { dailySpend, homeTasks, lastDays, ringShare } from './logic';
import { CardFailed, CardLoading, Stale } from './parts';

export function StatRow({ today }: { today: string }) {
  const router = useRouter();
  const money = useAmounts();
  const tasks = useTasks('all');
  const spending = useTransactions();
  const budgets = useBudgets();
  const water = useWaterLogs(today);
  const goals = useGoals();

  // Missing goals do not hide what was drunk: the default stands in.
  const goal = goals.data?.water_goal_ml ?? (goals.isError ? DEFAULT_GOALS.water_goal_ml : undefined);
  const sources = [tasks, spending, water];
  const lost = sources.find((query) => query.isError && !query.data);
  const stale = sources.find((query) => query.isError && query.data);

  const counts = tasks.data && homeTasks(tasks.data, today);
  const days = lastDays(today);
  const amounts = spending.data && dailySpend(spending.data, days);
  const spent = amounts?.[amounts.length - 1];
  const usual = spending.data ? usualDaily(spending.data, today) : null;
  const used = spending.data
    ? percentUsed(monthTotals(spending.data, today.slice(0, 7)).expense, limitOf(budgets.data, OVERALL))
    : null;
  const against = spent === undefined ? null : spendWord(spent, usual);
  const spendNote = used !== null ? `${used}% of budget used` : (against ?? undefined);
  const drunk = water.data && sumToday(water.data, (row) => row.ml, today);
  const share = drunk !== undefined && goal ? Math.round((drunk / goal) * 100) : 0;

  return (
    <View style={styles.box}>
      {stale && <Stale error={stale.error} />}
      <View style={styles.row}>
        {counts ? (
          <StatCard
            testID="brief-tasks"
            tone="tasks"
            icon={CheckCircleIcon}
            value={String(counts.open.length)}
            label="kaam baaki"
            note={`${counts.done}/${counts.total} ho gaye`}
            percent={ringShare(counts.done, counts.total) * 100}
            accessibilityLabel={`${counts.open.length} kaam baaki, aaj ke ${counts.total} mein se ${counts.done} ho gaye. Tasks kholo`}
            onPress={() => router.navigate('/tasks')}
          />
        ) : (
          !tasks.isError && <CardLoading testID="brief-tasks-loading" />
        )}
        {spent !== undefined ? (
          <StatCard
            testID="brief-money"
            tone="money"
            icon={WalletIcon}
            value={money.show(spent)}
            label="aaj kharch"
            note={spendNote}
            percent={used ?? ringShare(spent, usual ?? undefined) * 100}
            accessibilityLabel={`Aaj kharch ${money.say(spent)}${spendNote ? `, ${spendNote}` : ''}. Money kholo`}
            onPress={() => router.navigate('/money')}
          />
        ) : (
          !spending.isError && <CardLoading testID="brief-money-loading" />
        )}
        {drunk !== undefined && goal !== undefined ? (
          <StatCard
            testID="brief-water"
            tone="water"
            icon={DropIcon}
            value={`${share}%`}
            label="paani"
            note={`${drunk} / ${goal} ml${goals.data ? '' : ' (default goal)'}`}
            percent={share}
            accessibilityLabel={`Paani ${drunk} / ${goal} ml. Paani kholo`}
            onPress={() => router.push('/more/water')}
          />
        ) : (
          !water.isError && <CardLoading testID="brief-water-loading" />
        )}
      </View>
      {lost && (
        <CardFailed
          testID="home-stats"
          failed="Aaj ke figures load nahi hue."
          error={lost.error}
          onRetry={() => {
            for (const query of [...sources, goals, budgets]) void query.refetch();
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
