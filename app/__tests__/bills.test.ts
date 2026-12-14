/** Bill dates, statuses and reminders. No device, no network. */
import * as Notifications from 'expo-notifications';

import type { __notifications as Fake } from '../__mocks__/expo-notifications';
import {
  billReminders,
  billsDueSoon,
  billStatus,
  dueThisWeek,
  nextDue,
  reminderMissed,
  sortBills,
  whenWords,
  type Bill,
} from '@/features/bills/logic';
import { briefingInput, isQuiet } from '@/features/daily/logic';
import { syncBillReminders } from '@/features/notifications/schedule';

jest.mock('@/features/notifications/prefs', () => ({ loadReminderPrefs: jest.fn() }));

const fake = (Notifications as unknown as { __notifications: typeof Fake }).__notifications;

const bill = (over: Partial<Bill> = {}): Bill => ({
  id: 'b1',
  name: 'Bijli',
  amount: 850,
  due_on: '2026-12-20',
  first_due_on: '2026-12-20',
  repeat_rule: 'monthly',
  remind_days: 1,
  remind_style: 'alarm',
  category: 'Bills',
  ...over,
});

/** The dates of a schedule, each paid in turn. */
function dates(first: string, repeat_rule: Bill['repeat_rule'], count: number) {
  const found = [first];
  while (found.length < count) {
    found.push(nextDue({ first_due_on: first, repeat_rule }, found[found.length - 1])!);
  }
  return found;
}

describe('next due date', () => {
  it('keeps a bill due on the 31st on each month end, and returns to the 31st', () => {
    expect(dates('2026-12-31', 'monthly', 6)).toEqual([
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
    ]);
  });

  it('uses 29 February in a leap year', () => {
    expect(dates('2027-12-31', 'monthly', 3)[2]).toBe('2028-02-29');
    expect(dates('2028-02-29', 'yearly', 3)).toEqual(['2028-02-29', '2029-02-28', '2030-02-28']);
  });

  it('steps a week at a time, across a year end', () => {
    expect(dates('2026-12-28', 'weekly', 3)).toEqual(['2026-12-28', '2027-01-04', '2027-01-11']);
  });

  it('is nothing for a bill that does not repeat', () => {
    expect(nextDue(bill({ repeat_rule: 'none' }), '2026-12-20')).toBeNull();
  });
});

describe('status and totals', () => {
  const today = '2026-12-14';

  it('says overdue, today or upcoming by the India date', () => {
    expect(billStatus('2026-12-13', today)).toBe('overdue');
    expect(billStatus(today, today)).toBe('today');
    expect(billStatus('2026-12-15', today)).toBe('upcoming');
    expect(whenWords('2026-12-12', today)).toBe('2 din late');
    expect(whenWords(today, today)).toBe('aaj');
    expect(whenWords('2026-12-15', today)).toBe('kal');
    expect(whenWords('2026-12-16', today)).toBe('2 din mein');
  });

  it('adds up the next seven days and what is late', () => {
    const bills = [
      bill({ id: 'late', due_on: '2026-12-01', amount: 0.1 }),
      bill({ id: 'soon', due_on: '2026-12-20', amount: 0.2 }),
      bill({ id: 'unpriced', due_on: '2026-12-15', amount: null }),
      bill({ id: 'later', due_on: '2026-12-21', amount: 999 }),
    ];
    expect(dueThisWeek(bills, today)).toEqual({ count: 3, total: 0.3, unpriced: 1 });
    expect(sortBills(bills).map((b) => b.id)).toEqual(['late', 'unpriced', 'soon', 'later']);
  });

  it('gives the briefing counts and names, never amounts', () => {
    const bills = [
      bill({ name: 'Rent', due_on: '2026-12-17' }),
      bill({ name: 'Net', due_on: '2026-12-14' }),
      bill({ name: 'Gas', due_on: '2026-12-18' }),
      bill({ name: 'Old', due_on: '2026-12-01' }),
    ];
    expect(billsDueSoon(bills, today)).toEqual({ dueIn3Days: 2, names: ['Net', 'Rent'], overdue: 1 });

    const facts = {
      tasks: [],
      transactions: [],
      water: [],
      meals: [],
      goals: { water_goal_ml: 3000, calorie_goal: 2000 },
      budgetUsed: null,
      today,
      part: 'subah' as const,
    };
    const input = briefingInput({ ...facts, bills });
    expect(input.bills).toEqual({ dueIn3Days: 2, names: ['Net', 'Rent'], overdue: 1 });
    expect(JSON.stringify(input.bills)).not.toContain('850');
    expect(isQuiet(input)).toBe(false);
    expect(isQuiet(briefingInput({ ...facts, bills: [bill({ due_on: '2027-03-01' })] }))).toBe(true);
  });
});

describe('reminders', () => {
  // 10:00 IST on 14 December: today's 9 o'clock has passed.
  const NOW = new Date('2026-12-14T04:30:00Z');
  const fireAt = (id: string) => new Date(fake.scheduled.get(id)!.trigger!.date!).toISOString();

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    fake.reset();
    fake.grant();
  });
  afterEach(() => jest.useRealTimers());

  it('rings at 9 IST before month-end dates, for the next three of them', async () => {
    await syncBillReminders([bill({ due_on: '2026-12-31', first_due_on: '2026-12-31' })], true);

    expect(fake.ids()).toEqual(['bill-b1@2026-12-31', 'bill-b1@2027-01-31', 'bill-b1@2027-02-28']);
    expect(fireAt('bill-b1@2026-12-31')).toBe('2026-12-30T03:30:00.000Z');
    expect(fireAt('bill-b1@2027-02-28')).toBe('2027-02-27T03:30:00.000Z');
    expect(fake.scheduled.get('bill-b1@2026-12-31')!.content.title).toBe('Bijli: kal due hai');
  });

  it('counts three days back across a month, and says the name without an amount', async () => {
    const one = bill({ due_on: '2027-01-02', first_due_on: '2027-01-02', repeat_rule: 'none', remind_days: 3 });
    await syncBillReminders([one], true);

    expect(fake.ids()).toEqual(['bill-b1@2027-01-02']);
    expect(fireAt('bill-b1@2027-01-02')).toBe('2026-12-30T03:30:00.000Z');
    expect(fake.scheduled.get('bill-b1@2027-01-02')!.content.title).toBe('Bijli: 3 din mein due hai');
  });

  it('goes on to the next dates of an unpaid bill', () => {
    const late = bill({ due_on: '2026-11-20', first_due_on: '2026-11-20', remind_days: 0 });
    const { coming, past } = billReminders(late, NOW.getTime(), 2);
    expect(coming.map((one) => one.dueOn)).toEqual(['2026-12-20', '2027-01-20']);
    expect(past?.dueOn).toBe('2026-11-20');
  });

  it('drops the paid date and the removed bill', async () => {
    await syncBillReminders([bill()], true);
    expect(fake.ids()).toContain('bill-b1@2026-12-20');

    await syncBillReminders([bill({ due_on: '2027-01-20' })], true);
    expect(fake.ids()).not.toContain('bill-b1@2026-12-20');

    await syncBillReminders([], true);
    expect(fake.ids()).toEqual([]);
  });

  it('is silent when task reminders are off', async () => {
    await syncBillReminders([bill()], true);
    await syncBillReminders([bill()], false);
    expect(fake.ids()).toEqual([]);
  });

  it('knows when a reminder can no longer ring', () => {
    expect(reminderMissed('2026-12-15', 1, NOW.getTime())).toBe(true);
    expect(reminderMissed('2026-12-16', 1, NOW.getTime())).toBe(false);
    expect(reminderMissed('2026-12-10', 1, NOW.getTime())).toBe(false);
  });
});
