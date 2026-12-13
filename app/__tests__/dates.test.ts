import { CATEGORIES } from '@/lib/categories';
import { formatINR, istDayRange, todayIST } from '@/lib/dates';

describe('todayIST', () => {
  it('is already the next day just after midnight IST', () => {
    expect(todayIST(new Date('2026-12-11T19:00:00Z'))).toBe('2026-12-12');
  });

  it('is still the previous day just before midnight IST', () => {
    expect(todayIST(new Date('2026-12-11T18:29:00Z'))).toBe('2026-12-11');
  });

  it('flips exactly at midnight IST', () => {
    expect(todayIST(new Date('2026-12-11T18:30:00Z'))).toBe('2026-12-12');
  });

  it('defaults to the current instant', () => {
    jest.useFakeTimers({ now: new Date('2026-12-31T20:00:00Z') });
    expect(todayIST()).toBe('2027-01-01');
    jest.useRealTimers();
  });
});

describe('istDayRange', () => {
  it('returns the UTC instants that bound an IST day', () => {
    expect(istDayRange('2026-12-12')).toEqual({
      from: '2026-12-11T18:30:00.000Z',
      to: '2026-12-12T18:30:00.000Z',
    });
  });

  it('crosses a month boundary', () => {
    expect(istDayRange('2026-03-01')).toEqual({
      from: '2026-02-28T18:30:00.000Z',
      to: '2026-03-01T18:30:00.000Z',
    });
  });
});

describe('formatINR', () => {
  it.each([
    [1234.5, '₹1,234.50'],
    [0, '₹0'],
    [999, '₹999'],
    [100000, '₹1,00,000'],
    [12345678.9, '₹1,23,45,678.90'],
    [-1500, '-₹1,500'],
    [-0.001, '₹0'],
    [12.05, '₹12.05'],
    [0.999, '₹1'],
    [-0.5, '-₹0.50'],
  ])('formats %p as %s', (value, expected) => {
    expect(formatINR(value)).toBe(expected);
  });

  it('shows paise only when there are some', () => {
    expect(formatINR(120)).toBe('₹120');
    expect(formatINR(120.1)).toBe('₹120.10');
  });

  it('does not invent an amount for a non-number', () => {
    expect(formatINR(Number.NaN)).toBe('₹—');
  });
});

describe('CATEGORIES', () => {
  it('matches the fixed lists in the plan', () => {
    expect(CATEGORIES.expense).toEqual([
      'Food', 'Transport', 'Bills', 'Shopping', 'Health',
      'Education', 'Entertainment', 'Rent', 'Savings', 'Other',
    ]);
    expect(CATEGORIES.income).toEqual(['Salary', 'Freelance', 'Gift', 'Other']);
  });
});
