import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useBills } from '@/features/bills/queries';
import { useCalendarForBriefing } from '@/features/google/calendar';
import { OVERALL, percentUsed } from '@/features/budgets/logic';
import { limitOf, useBudgets } from '@/features/budgets/queries';
import { DEFAULT_GOALS } from '@/features/health/logic';
import { useGoals, useMealLogs, useWaterLogs } from '@/features/health/queries';
import { activeStats, daySummary } from '@/features/habits/logic';
import { useHabitLogs, useHabits } from '@/features/habits/queries';
import { monthTotals } from '@/features/money/logic';
import { useTransactions } from '@/features/money/queries';
import { useTasks } from '@/features/tasks/queries';
import { callAi } from '@/lib/ai';
import type { DayPart } from '@/theme/dayPart';

import { getOrCreateDaily, recentLearnPayloads, type DailyKind } from './cache';
import { learnKind, makeLearnCard } from './learn';
import { briefingInput, type BriefingInput } from './logic';
import type { TopicId } from './topics';
import { must, validateBriefing, validateLearnPayload, type LearnCard } from './validators';

export const DAILY_KEY = 'daily_cache';
const RECENT_KEY = [DAILY_KEY, 'recent'];
const RECENT_SHOWN = 10;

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
    queryFn: async () => {
      const value = await getOrCreateDaily(kind, day, generate, { validate });
      if (kind.startsWith('learning_card')) void client.invalidateQueries({ queryKey: RECENT_KEY });
      return value;
    },
    enabled: ready,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  const refresh = useMutation({
    mutationKey: [DAILY_KEY, kind],
    mutationFn: () => getOrCreateDaily(kind, day, generate, { validate, force: true }),
    onSuccess: (made) => {
      client.setQueryData([DAILY_KEY, kind, day], made);
      if (kind.startsWith('learning_card')) void client.invalidateQueries({ queryKey: RECENT_KEY });
    },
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

export function useLearnCard(today: string, topic?: TopicId) {
  return useDaily(learnKind(topic), today, validateLearnPayload, () => makeLearnCard(today, topic), true);
}

/** The cards already made, newest day first, each once. No AI call. */
export function useRecentCards() {
  return useQuery({
    queryKey: RECENT_KEY,
    queryFn: async (): Promise<LearnCard[]> => {
      const seen = new Set<string>();
      return (await recentLearnPayloads(RECENT_SHOWN)).flatMap((raw) => {
        const card = validateLearnPayload(raw)?.card;
        if (!card || seen.has(card.title)) return [];
        seen.add(card.title);
        return [card];
      });
    },
  });
}

/**
 * What the briefing is made from, read through the same queries as Home's cards: the AI's input, or
 * why it could not be read.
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
    return { input: null, error: lost?.error ?? null, retry };
  }

  const month = monthTotals(transactions.data, today.slice(0, 7)).expense;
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
  return { input, error: null, retry };
}
