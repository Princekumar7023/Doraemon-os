/**
 * Watches the saved entries and budgets and gives the 80% and 100% alerts. Like ReminderSync it
 * follows the cached data rather than each button, so every way money changes is covered: adding,
 * editing, the Assistant's Confirm, and a change of budget. It draws nothing.
 */
import { useEffect } from 'react';

import { useTransactions } from '@/features/money/queries';
import { useWake } from '@/features/notifications/permissions';
import { useReminderPrefs } from '@/features/notifications/prefs';
import { inBackground } from '@/features/notifications/schedule';
import { useAuth } from '@/lib/auth';
import { useToday } from '@/lib/useToday';

import { checkBudgets } from './alerts';
import { monthOf, type Budget } from './logic';
import { useBudgets } from './queries';

export function BudgetSync() {
  const { status } = useAuth();
  return status === 'signedIn' ? <Following /> : null;
}

function Following() {
  const { data: budgets } = useBudgets();
  // Without a budget there is nothing to watch, and the entries are not read for it.
  return budgets && budgets.length > 0 ? <Watching budgets={budgets} /> : null;
}

function Watching({ budgets }: { budgets: Budget[] }) {
  const { data: rows } = useTransactions();
  const { data: prefs } = useReminderPrefs();
  const month = monthOf(useToday());
  // Runs the check again when permission may have changed.
  const wake = useWake();

  useEffect(() => {
    if (rows && prefs?.budget_alerts) inBackground(() => checkBudgets(budgets, rows, month));
  }, [budgets, rows, prefs, month, wake]);

  return null;
}
