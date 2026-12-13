/**
 * Gives the budget alerts that are due, once per category, threshold and month. What has been
 * given is remembered on the phone for the current month; a new month starts empty. An alert that
 * could not be shown (switch off, no permission) is not remembered, so it comes later.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { notifyBudget } from '@/features/notifications/schedule';
import type { Transaction } from '@/features/money/logic';

import { dueAlerts, type Budget } from './logic';

const KEY = 'budget-alerts';

async function givenIn(month: string): Promise<string[]> {
  try {
    const stored = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null');
    return stored?.month === month && Array.isArray(stored.sent) ? stored.sent : [];
  } catch {
    return [];
  }
}

// One check at a time: two overlapping ones would both find the same alert not yet given.
let tail: Promise<unknown> = Promise.resolve();

export function checkBudgets(budgets: Budget[], rows: Transaction[], month: string): Promise<void> {
  const run = tail.then(async () => {
    const sent = await givenIn(month);
    for (const { category, status, keys } of dueAlerts(budgets, rows, month, sent)) {
      if (!(await notifyBudget(category, status))) continue;
      sent.push(...keys);
      await AsyncStorage.setItem(KEY, JSON.stringify({ month, sent }));
    }
  });
  tail = run.catch(() => {});
  return run;
}
