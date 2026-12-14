import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useBills } from '@/features/bills/queries';
import { useCalendarForBriefing } from '@/features/google/calendar';
import { OVERALL, percentUsed } from '@/features/budgets/logic';
import { limitOf, useBudgets } from '@/features/budgets/queries';
import { DEFAULT_GOALS, sumToday } from '@/features/health/logic';
import { useGoals, useMealLogs, useWaterLogs } from '@/features/health/queries';
import { activeStats, daySummary } from '@/features/habits/logic';
import { useHabitLogs, useHabits } from '@/features/habits/queries';
import { homeTasks } from '@/features/home/logic';
import { monthTotals, totals } from '@/features/money/logic';
import { useTransactions } from '@/features/money/queries';
import { useTasks } from '@/features/tasks/queries';
import { callAi } from '@/lib/ai';
import type { DayPart } from '@/theme/dayPart';

import { getOrCreateDaily, type DailyKind } from './cache';
import { makeLearnCard } from './learn';
import { briefingInput, usualDaily, type BriefingInput } from './logic';
import { must, validateBriefing, validateLearnPayload } from './validators';

export const DAILY_KEY = 'daily_cache';

/**
 * Today's stored one, made when there is none. `refresh` makes another and keeps the old one on
 * screen until it has. Neither retries by itself: each try is an AI call.
 */
export function useDaily<T>(
  kind: DailyKind,
  day: string,
  validate: (raw: unknown) => T | null,
  generate: () => Promise<T>,
  ready: boolean,
) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [DAILY_KEY, kind, day],
    queryFn: () => getOrCreateDaily(kind, day, generate, { validate }),
    enabled: ready,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  const refresh = useMutation({
    mutationKey: [DAILY_KEY, kind],
    mutationFn: () => getOrCreateDaily(kind, day, generate, { validate, force: true }),
    onSuccess: (made) => client.setQueryData([DAILY_KEY, kind, day], made),
  });
  return { query, refresh };
}

export function useBriefing(today: string, input: BriefingInput | null) {
  const generate = async () => {
    if (!input) throw new Error('the day is not loaded');
    return callAi('briefing', input, (raw) => must(validateBriefing(raw)));
  };
  return useDaily('briefing', today, validateBriefing, generate, input !== null);
}

export function useLearnCard(today: string) {
  return useDaily('learning_card', today, validateLearnPayload, () => makeLearnCard(today), true);
}

export type ChipFigures = {
  open: number;
  done: number;
  spentToday: number;
  usual: number | null;
  drunk: number;
  waterGoal: number;
};

/**
 * What the briefing is made from, read through the same queries as Home's cards: the AI's input,
 * the chips' live figures, or why they could not be read.
 */
export function useDayFacts(today: string, part: DayPart) {
  const tasks = useTasks('all');
  const transactions = useTransactions();
  const water = useWaterLogs(today);
  const meals = useMealLogs(today);
  const goals = useGoals();
  const budgets = useBudgets();
  const habits = useHabits();
  const logs = useHabitLogs();
  const bills = useBills();
  // Waits only while an earlier Google connection is being checked or the events are read.
  const calendar = useCalendarForBriefing(today);

  const retry = () => {
    for (const query of [tasks, transactions, water, meals, goals, budgets]) {
      if (query.isError) void query.refetch();
    }
  };
  const lost = [tasks, transactions, water, meals].find((query) => query.isError && !query.data);

  // Goals and budgets only colour the picture: without them the defaults and no budget stand in.
  const goal = goals.data ?? (goals.isError ? DEFAULT_GOALS : undefined);
  const budgetsRead = budgets.data !== undefined || budgets.isError;
  // Habits are an extra: a failure to read them must not cost the briefing.
  const habitsRead = Boolean(habits.data && logs.data) || habits.isError || logs.isError;
  // Bills are an extra too.
  const billsRead = bills.data !== undefined || bills.isError;
  if (
    !tasks.data || !transactions.data || !water.data || !meals.data || !goal ||
    !budgetsRead || !habitsRead || !billsRead || calendar === undefined
  ) {
    return { input: null, figures: null, error: lost?.error ?? null, retry };
  }

  const home = homeTasks(tasks.data, today);
  const month = monthTotals(transactions.data, today.slice(0, 7)).expense;
  const figures: ChipFigures = {
    open: home.open.length,
    done: home.done,
    spentToday: totals(transactions.data.filter((row) => row.occurred_on === today)).expense,
    usual: usualDaily(transactions.data, today),
    drunk: sumToday(water.data, (row) => row.ml, today),
    waterGoal: goal.water_goal_ml,
  };
  const summary =
    habits.data && logs.data ? daySummary(activeStats(habits.data, logs.data, today)) : null;
  const input = briefingInput({
    tasks: tasks.data,
    transactions: transactions.data,
    water: water.data,
    meals: meals.data,
    goals: goal,
    budgetUsed: percentUsed(month, limitOf(budgets.data, OVERALL)),
    today,
    part,
    habits: summary && { total: summary.total, leftToday: summary.left, bestStreak: summary.bestCurrent },
    bills: bills.data,
    calendar,
  });
  return { input, figures, error: null, retry };
}
