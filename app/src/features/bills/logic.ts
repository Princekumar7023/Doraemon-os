/**
 * Bills: when they fall due, what they are called on screen, and when they are announced. Every
 * date is an India calendar date (YYYY-MM-DD), so the sums are on whole days, with no time zone.
 */
import { istDayRange, todayIST } from '@/lib/dates';
import { DATE_ONLY_HOUR, type RemindStyle } from '@/lib/repeat';

export const BILL_REPEATS = ['none', 'weekly', 'monthly', 'yearly'] as const;
export type BillRepeat = (typeof BILL_REPEATS)[number];
export const BILL_REPEAT_LABELS: Record<BillRepeat, string> = {
  none: 'Ek baar',
  weekly: 'Har hafte',
  monthly: 'Har mahine',
  yearly: 'Har saal',
};

export const REMIND_DAYS = [0, 1, 3] as const;
export type RemindDays = (typeof REMIND_DAYS)[number];
export const REMIND_LABELS: Record<RemindDays, string> = {
  0: 'Usi din',
  1: '1 din pehle',
  3: '3 din pehle',
};

export const BILL_NAME_MAX = 80;

export type Bill = {
  id: string;
  name: string;
  amount: number | null;
  /** The next unpaid date. */
  due_on: string;
  /** The first one: a repeating bill's days are counted from it. */
  first_due_on: string;
  repeat_rule: BillRepeat;
  remind_days: RemindDays;
  remind_style: RemindStyle;
  category: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const utc = (day: string) => Date.parse(`${day}T00:00:00.000Z`);
const dayOf = (instant: number) => new Date(instant).toISOString().slice(0, 10);

export const addDays = (day: string, days: number) => dayOf(utc(day) + days * DAY_MS);
/** Below nothing once the date has passed. */
export const daysUntil = (day: string, today: string) => Math.round((utc(day) - utc(today)) / DAY_MS);

/** The same day `months` later, or that month's last day when it is shorter. */
function addMonths(first: string, months: number): string {
  const [year, month, date] = first.split('-').map(Number);
  // Day 0 of the following month is the last day of this one.
  const length = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return dayOf(Date.UTC(year, month - 1 + months, Math.min(date, length)));
}

/** The `n`th date of a schedule, the first being 0. */
function cycle(first: string, repeat: BillRepeat, n: number): string {
  if (repeat === 'weekly') return addDays(first, 7 * n);
  return addMonths(first, repeat === 'yearly' ? 12 * n : n);
}

/** The first date of the schedule after `after`; null for a bill that does not repeat. */
export function nextDue(bill: Pick<Bill, 'first_due_on' | 'repeat_rule'>, after: string): string | null {
  const { first_due_on: first, repeat_rule: repeat } = bill;
  if (repeat === 'none') return null;
  const [year, month] = first.split('-').map(Number);
  const [endYear, endMonth] = after.split('-').map(Number);
  // A count that cannot be past the answer, then forward one at a time.
  const guess =
    repeat === 'weekly'
      ? Math.floor(daysUntil(after, first) / 7)
      : repeat === 'monthly'
        ? (endYear - year) * 12 + endMonth - month
        : endYear - year;
  let n = Math.max(0, guess);
  while (cycle(first, repeat, n) <= after) n += 1;
  return cycle(first, repeat, n);
}

export type BillStatus = 'overdue' | 'today' | 'upcoming';

export function billStatus(dueOn: string, today: string): BillStatus {
  return dueOn < today ? 'overdue' : dueOn === today ? 'today' : 'upcoming';
}

/** "aaj", "kal", "2 din mein" or "3 din late". */
export function whenWords(dueOn: string, today: string): string {
  const days = daysUntil(dueOn, today);
  if (days < 0) return `${-days} din late`;
  return days === 0 ? 'aaj' : days === 1 ? 'kal' : `${days} din mein`;
}

/** Nearest date first. */
export const sortBills = (bills: Bill[]): Bill[] =>
  [...bills].sort((a, b) => a.due_on.localeCompare(b.due_on) || a.name.localeCompare(b.name));

/** What is to be paid in the next seven days, today included, with what is already late. */
export function dueThisWeek(bills: Bill[], today: string) {
  const end = addDays(today, 6);
  const due = bills.filter((bill) => bill.due_on <= end);
  const paise = due.reduce((sum, bill) => sum + Math.round((bill.amount ?? 0) * 100), 0);
  return {
    count: due.length,
    total: paise / 100,
    unpriced: due.filter((bill) => bill.amount === null).length,
  };
}

/** For the briefing: what falls due today or in the next three days, and how many are late. */
export function billsDueSoon(bills: Bill[], today: string) {
  const end = addDays(today, 3);
  const soon = sortBills(bills.filter((bill) => bill.due_on >= today && bill.due_on <= end));
  return {
    dueIn3Days: soon.length,
    names: soon.map((bill) => bill.name),
    overdue: bills.filter((bill) => bill.due_on < today).length,
  };
}

/** 09:00 IST, `remindDays` before the date. */
export function remindAt(dueOn: string, remindDays: number): number {
  return Date.parse(istDayRange(addDays(dueOn, -remindDays)).from) + DATE_ONLY_HOUR * HOUR_MS;
}

/** Stops a runaway loop: far more cycles than any real bill has behind it. */
const MAX_CYCLES = 2000;

export type Announcement = { dueOn: string; time: number };

/**
 * The reminders around `now`: up to `count` still to come, soonest first, and the last one already
 * past. A repeating bill's later dates are announced whether or not the earlier ones were paid.
 */
export function billReminders(
  bill: Bill,
  now: number,
  count: number,
): { coming: Announcement[]; past: Announcement | null } {
  const coming: Announcement[] = [];
  let past: Announcement | null = null;
  let dueOn: string | null = bill.due_on;
  for (let at = 0; dueOn !== null && coming.length < count && at < MAX_CYCLES; at += 1) {
    const time = remindAt(dueOn, bill.remind_days);
    if (time > now) coming.push({ dueOn, time });
    else past = { dueOn, time };
    dueOn = nextDue(bill, dueOn);
  }
  return { coming, past };
}

/** The notification's words. No amount: it shows on a locked phone. */
export function reminderText({ name, remind_days }: Pick<Bill, 'name' | 'remind_days'>): string {
  const when = remind_days === 0 ? 'aaj' : remind_days === 1 ? 'kal' : `${remind_days} din mein`;
  return `${name}: ${when} due hai`;
}

/** Whether this date's reminder time has gone by although the date itself has not. */
export function reminderMissed(dueOn: string, remindDays: number, now: number): boolean {
  return dueOn >= todayIST(new Date(now)) && remindAt(dueOn, remindDays) <= now;
}
