import { istClock, istDayRange, todayIST } from '@/lib/dates';
import type { Repeat, RemindStyle } from '@/lib/repeat';

export type Task = {
  id: string;
  title: string;
  notes: string | null;
  due_at: string | null;
  /** 1 is high, 3 is low. */
  priority: 1 | 2 | 3;
  done_at: string | null;
  /** 'none' or left out: it happens once. */
  repeat_rule?: Repeat;
  /** The first date of a repeat; later ones keep its day and time. */
  repeat_anchor?: string | null;
  /** Left out: 'alarm'. */
  remind_style?: RemindStyle;
};

export type TaskFilter = 'all' | 'today' | 'done';

export const PRIORITY_LABELS = { 1: 'High', 2: 'Medium', 3: 'Low' } as const;

export function isDueToday(task: Pick<Task, 'due_at'>, today: string): boolean {
  return task.due_at !== null && todayIST(new Date(task.due_at)) === today;
}

const dueTime = (task: Task) => (task.due_at ? Date.parse(task.due_at) : Number.MAX_SAFE_INTEGER);

/** Open before done, then high priority first, then earliest due date (no due date last). */
/** Title or notes. */
export function matchesTask(task: Pick<Task, 'title' | 'notes'>, q: string): boolean {
  const query = q.trim().toLowerCase();
  return task.title.toLowerCase().includes(query) || (task.notes ?? '').toLowerCase().includes(query);
}

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) =>
      Number(a.done_at !== null) - Number(b.done_at !== null) ||
      a.priority - b.priority ||
      dueTime(a) - dueTime(b),
  );
}

export function filterTasks(tasks: Task[], filter: TaskFilter, today: string): Task[] {
  return sortTasks(
    tasks.filter((task) => {
      if (filter === 'today') return isDueToday(task, today);
      if (filter === 'done') return task.done_at !== null;
      return true;
    }),
  );
}

/**
 * The instant for a date (YYYY-MM-DD) and time (HH:mm) in India. Without a time it is IST
 * midnight, which the app shows as a date only.
 */
export function dueAtIST(day: string, time: string | null): string {
  const [hours, minutes] = (time ?? '00:00').split(':').map(Number);
  const midnight = Date.parse(istDayRange(day).from);
  return new Date(midnight + (hours * 60 + minutes) * 60_000).toISOString();
}

/** The reverse of `dueAtIST`: the date and time a saved due instant stands for. */
export function dueParts(dueAt: string | null): { day: string | null; time: string | null } {
  if (!dueAt) return { day: null, time: null };
  const time = istClock(dueAt);
  return { day: todayIST(new Date(dueAt)), time: time === '00:00' ? null : time };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "12 Dec 2026". */
export function formatDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return `${date} ${MONTHS[month - 1]} ${year}`;
}

/** "17:05" becomes "5:05 PM". */
export function formatTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const twelve = hours % 12 || 12;
  return `${twelve}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

/** A due date as shown in the list, always in IST: "Today, 5:00 PM", "5 Dec". */
export function formatDue(dueAt: string, today: string): string {
  const day = todayIST(new Date(dueAt));
  const minutes = Math.floor((Date.parse(dueAt) - Date.parse(istDayRange(day).from)) / 60_000);
  const tomorrow = todayIST(new Date(istDayRange(today).to));

  let label = formatDay(day);
  if (day === today) label = 'Today';
  else if (day === tomorrow) label = 'Tomorrow';
  else if (day.slice(0, 4) === today.slice(0, 4)) label = label.slice(0, -5);

  if (minutes === 0) return label;
  return `${label}, ${formatTime(`${Math.floor(minutes / 60)}:${minutes % 60}`)}`;
}
