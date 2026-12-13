/**
 * What the Assistant is told about Prince's day. Short (at most CONTEXT_MAX characters), and only
 * what is live: soft-deleted and finished rows are left out. Notes are never sent.
 */
import type { MealLog, WaterLog } from '@/features/health/logic';
import { sumToday } from '@/features/health/logic';
import { totals, type Transaction } from '@/features/money/logic';
import { cut } from '@/features/notes/logic';
import { formatDue, PRIORITY_LABELS, type Task } from '@/features/tasks/logic';
import { formatINR } from '@/lib/dates';

export const CONTEXT_MAX = 2000;
/** The chat the model sees: the last few messages, each cut short. */
export const HISTORY_MAX = 10;
export const MESSAGE_MAX = 1000;

const LINE_MAX = 120;
const MAX_TASKS = 12;
const MAX_SPENDS = 6;

type Live = { deleted_at?: string | null };

export type ContextData = {
  tasks: (Task & Live)[];
  transactions: (Transaction & Live)[];
  water: (WaterLog & Live)[];
  meals: (MealLog & Live)[];
  today: string;
};

const live = <T extends Live>(rows: T[]) => rows.filter((row) => row.deleted_at == null);
const short = (text: string) => cut(text.replace(/\s+/g, ' ').trim(), LINE_MAX);

/** Lines are added in order of importance until the next one would not fit. */
export function buildContext({ tasks, transactions, water, meals, today }: ContextData): string {
  const open = live(tasks).filter((task) => task.done_at === null);
  const money = live(transactions);
  const spentToday = totals(money.filter((row) => row.occurred_on === today)).expense;
  const month = totals(money.filter((row) => row.occurred_on.startsWith(today.slice(0, 7))));
  const ml = sumToday(live(water), (row) => row.ml, today);
  const todaysMeals = live(meals).filter((row) => sumToday([row], () => 1, today) === 1);
  const kcal = todaysMeals.reduce((sum, row) => sum + row.calories, 0);

  const lines = [
    `Today (IST): ${today}`,
    `Water today: ${ml} ml`,
    `Meals today: ${todaysMeals.length}, about ${kcal} kcal`,
    `Spent today: ${formatINR(spentToday)}`,
    `This month: spent ${formatINR(month.expense)}, income ${formatINR(month.income)}`,
    `Open tasks (${open.length}):`,
    ...open
      .slice(0, MAX_TASKS)
      .map(
        (task) =>
          `- ${short(task.title)} [${PRIORITY_LABELS[task.priority]}${task.due_at ? `, due ${formatDue(task.due_at, today)}` : ''}]`,
      ),
    'Recent money:',
    ...money
      .slice(0, MAX_SPENDS)
      .map(
        (row) =>
          `- ${row.occurred_on} ${row.kind === 'expense' ? '-' : '+'}${formatINR(Number(row.amount))} ${row.category}${row.note ? ` (${short(row.note)})` : ''}`,
      ),
  ];

  let text = '';
  for (const line of lines) {
    const next = text ? `${text}\n${line}` : line;
    if (next.length > CONTEXT_MAX) break;
    text = next;
  }
  return text;
}

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

/** The input of the `assistant` AI task. */
export function chatInput(history: ChatTurn[], context: string, today: string) {
  return {
    messages: history
      .filter((turn) => turn.content.trim() !== '')
      .slice(-HISTORY_MAX)
      .map((turn) => ({ role: turn.role, content: cut(turn.content, MESSAGE_MAX) })),
    context,
    today,
  };
}
