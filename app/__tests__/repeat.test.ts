import { announcements, nextAfterDone, occurrenceAfter, type Repeat } from '@/lib/repeat';

/** An instant written in India's time. */
const ist = (day: string, time = '00:00') => Date.parse(`${day}T${time}:00+05:30`);
const iso = (day: string, time = '00:00') => new Date(ist(day, time)).toISOString();

/** The next `count` occurrences after the anchor, as IST dates. */
function series(anchorDay: string, repeat: Repeat, count: number): string[] {
  const anchor = ist(anchorDay, '21:30');
  const days: string[] = [];
  let after = anchor;
  for (let i = 0; i < count; i += 1) {
    after = occurrenceAfter(anchor, repeat, after)!;
    expect(new Date(after + 5.5 * 3600_000).toISOString().slice(11, 16)).toBe('21:30');
    days.push(new Date(after + 5.5 * 3600_000).toISOString().slice(0, 10));
  }
  return days;
}

describe('occurrenceAfter', () => {
  it('keeps the anchor day of month, clamped at short month ends', () => {
    expect(series('2027-01-31', 'monthly', 4)).toEqual(['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
    expect(series('2028-01-30', 'monthly', 2)).toEqual(['2028-02-29', '2028-03-30']);
    expect(series('2026-12-31', 'monthly', 2)).toEqual(['2027-01-31', '2027-02-28']);
  });

  it('counts days across month and year ends', () => {
    expect(series('2026-12-30', 'daily', 3)).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
    expect(series('2026-02-25', 'weekly', 2)).toEqual(['2026-03-04', '2026-03-11']);
  });

  it('skips Saturday and Sunday for weekdays', () => {
    // 2026-12-18 is a Friday.
    expect(series('2026-12-18', 'weekdays', 2)).toEqual(['2026-12-21', '2026-12-22']);
  });

  it('gives the anchor first, and nothing after it without repeat', () => {
    const anchor = ist('2026-12-20', '10:00');
    expect(occurrenceAfter(anchor, 'daily', ist('2026-12-14'))).toBe(anchor);
    expect(occurrenceAfter(anchor, 'none', anchor)).toBeNull();
  });
});

describe('nextAfterDone', () => {
  const today = '2026-12-14';

  it('moves to tomorrow when done on its day, or when overdue', () => {
    expect(nextAfterDone(iso(today, '21:00'), null, 'daily', today)).toBe(iso('2026-12-15', '21:00'));
    expect(nextAfterDone(iso('2026-12-10', '21:00'), iso('2026-12-01', '21:00'), 'daily', today)).toBe(
      iso('2026-12-15', '21:00'),
    );
  });

  it('moves past the one done early', () => {
    expect(nextAfterDone(iso('2026-12-20', '09:00'), null, 'weekly', today)).toBe(iso('2026-12-27', '09:00'));
  });

  it('keeps a month-end anchor after February', () => {
    expect(nextAfterDone(iso('2027-02-28'), iso('2027-01-31'), 'monthly', '2027-02-28')).toBe(iso('2027-03-31'));
  });

  it('gives nothing without a repeat', () => {
    expect(nextAfterDone(iso(today), null, 'none', today)).toBeNull();
  });
});

describe('announcements', () => {
  const now = ist('2026-12-14', '12:00');

  it('rings a date-only one at 9, and remembers a time just passed', () => {
    expect(announcements({ at: iso('2026-12-15'), repeat: 'none' }, now, 7)).toEqual({
      coming: [ist('2026-12-15', '09:00')],
      past: null,
    });
    expect(announcements({ at: iso('2026-12-14', '11:00'), repeat: 'none' }, now, 7)).toEqual({
      coming: [],
      past: ist('2026-12-14', '11:00'),
    });
  });

  it('lines up the coming ones of a repeat, starting no earlier than the current one', () => {
    const daily = announcements({ at: iso('2026-12-16', '08:00'), anchor: iso('2026-12-01', '08:00'), repeat: 'daily' }, now, 3);
    expect(daily.coming).toEqual([ist('2026-12-16', '08:00'), ist('2026-12-17', '08:00'), ist('2026-12-18', '08:00')]);
    const overdue = announcements({ at: iso('2026-12-10', '08:00'), repeat: 'daily' }, now, 2);
    expect(overdue).toEqual({ coming: [ist('2026-12-15', '08:00'), ist('2026-12-16', '08:00')], past: ist('2026-12-14', '08:00') });
  });
});
