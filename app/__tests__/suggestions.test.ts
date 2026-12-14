/** Suggestions: the AI's cards checked, the IST clash maths, and what becomes a task. */
import { addDays, clashes, eventDays, eventWhen, noticedText, taskFrom, type CalendarEvent } from '@/features/suggestions/logic';
import { makeSuggestions } from '@/features/suggestions/queries';
import { parseSuggestion, validateCards } from '@/features/suggestions/validators';

const mockCallAi = jest.fn();
jest.mock('@/lib/ai', () => ({ callAi: (...args: unknown[]) => mockCallAi(...args) }));
const mockUpsert = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ upsert: (...args: unknown[]) => mockUpsert(...args) }) },
}));

describe('validateCards', () => {
  const sent = new Set(['m1', 'm2']);

  it('keeps one card per sent item, with its own fields only, cut to size', () => {
    const cards = validateCards(
      {
        cards: [
          { ref: 'm1', title: '  Fees   bharo ', why: 'Kal tak', steps: ['a', 'b', 'c', 'd'], facts: [{ text: 'x', source: 'Mail' }], starts_on: '2026-12-16', actions: [{ type: 'create_task' }] },
          { ref: 'm1', title: 'Second card for the same mail' },
          { ref: 'never-sent', title: 'Invented' },
          { ref: 'm2', title: 'x'.repeat(500) },
        ],
      },
      sent,
    );
    expect(cards).toHaveLength(2);
    expect(cards[0]).toEqual({ ref: 'm1', title: 'Fees bharo', why: 'Kal tak', steps: ['a', 'b', 'c'], facts: [{ text: 'x', source: 'Mail' }], starts_on: '2026-12-16', ends_on: null });
    expect(cards[1].title).toHaveLength(120);
  });

  it('treats an empty list as nothing to do, and anything else as a bad answer', () => {
    expect(validateCards({ cards: [] }, sent)).toEqual([]);
    expect(() => validateCards({ reply: 'ok' }, sent)).toThrow();
    expect(() => validateCards(null, sent)).toThrow();
  });

  it('drops a bad date and a range that ends before it starts', () => {
    const [bad] = validateCards({ cards: [{ ref: 'm1', title: 't', starts_on: 'kal' }] }, sent);
    expect(bad.starts_on).toBeNull();
    const [back] = validateCards({ cards: [{ ref: 'm1', title: 't', starts_on: '2026-12-20', ends_on: '2026-12-10' }] }, sent);
    expect(back).toMatchObject({ starts_on: '2026-12-20', ends_on: null });
  });
});

describe('parseSuggestion', () => {
  it('drops a link that is not http(s)', () => {
    const row = parseSuggestion({
      id: '1', source_kind: 'share', source_ref: 'h', title: 't', why: '', noticed_at: '2026-12-14T05:00:00Z',
      steps: [], facts: [], resource: { label: 'x', url: 'javascript:alert(1)' }, starts_on: null, ends_on: null, status: 'new',
    });
    expect(row?.resource).toEqual({ label: 'x' });
    expect(parseSuggestion({ id: 1 })).toBeNull();
  });
});

describe('the clash check (IST)', () => {
  const timed = (id: string, start: string, end: string): CalendarEvent => ({ id, title: id, start, end });

  it('reads a timed event by its IST day, including one just after IST midnight', () => {
    // 19:00 UTC on the 15th is 00:30 IST on the 16th.
    expect(eventDays(timed('late', '2026-12-15T19:00:00Z', '2026-12-15T20:00:00Z'))).toEqual({ first: '2026-12-16', last: '2026-12-16' });
    // Ending exactly at IST midnight does not touch the next day.
    expect(eventDays(timed('m', '2026-12-16T10:00:00+05:30', '2026-12-17T00:00:00+05:30'))).toEqual({ first: '2026-12-16', last: '2026-12-16' });
  });

  it('reads an all-day event with Google\'s exclusive end date', () => {
    expect(eventDays({ id: 'a', title: 'Trip', start: '2026-12-18', end: '2026-12-21' })).toEqual({ first: '2026-12-18', last: '2026-12-20' });
  });

  it('counts the events that share a day with the date or range', () => {
    const events = [
      timed('before', '2026-12-15T10:00:00+05:30', '2026-12-15T11:00:00+05:30'),
      timed('on', '2026-12-16T10:00:00+05:30', '2026-12-16T11:00:00+05:30'),
      timed('midnight', '2026-12-15T19:00:00Z', '2026-12-15T19:30:00Z'),
      { id: 'trip', title: 'Trip', start: '2026-12-17', end: '2026-12-19' },
      timed('after', '2026-12-19T10:00:00+05:30', '2026-12-19T11:00:00+05:30'),
    ];
    expect(clashes({ starts_on: '2026-12-16' }, events).map((e) => e.id)).toEqual(['on', 'midnight']);
    expect(clashes({ starts_on: '2026-12-16', ends_on: '2026-12-18' }, events).map((e) => e.id)).toEqual(['on', 'midnight', 'trip']);
    expect(clashes({ starts_on: null }, events)).toEqual([]);
  });

  it('says when an event is', () => {
    expect(eventWhen(timed('x', '2026-12-14T09:30:00Z', '2026-12-14T10:00:00Z'), '2026-12-14')).toBe('Aaj 15:00');
    expect(eventWhen({ id: 'a', title: 'a', start: '2026-12-15', end: '2026-12-16' }, '2026-12-14')).toBe('Kal (poora din)');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('words and the task', () => {
  const now = new Date('2026-12-14T06:00:00Z');

  it('says when it was noticed, in IST', () => {
    expect(noticedText('2026-12-14T04:00:00Z', now)).toBe('Noticed aaj 09:30');
    expect(noticedText('2026-12-13T15:00:00Z', now)).toBe('Noticed kal 20:30');
    expect(noticedText('2026-12-09T15:00:00Z', now)).toBe('Noticed 9 Dec');
  });

  it('makes a task due at 09:00 IST on the deadline, never in the past', () => {
    expect(taskFrom({ title: 'Fees bharo', starts_on: '2026-12-16' }, '2026-12-14')).toEqual({
      type: 'create_task', title: 'Fees bharo', due_at: '2026-12-16T03:30:00.000Z', priority: 2,
    });
    expect(taskFrom({ title: 'Old', starts_on: '2026-12-01' }, '2026-12-14')).toEqual({ type: 'create_task', title: 'Old', priority: 2 });
  });
});

describe('makeSuggestions', () => {
  beforeEach(() => {
    mockCallAi.mockReset();
    mockUpsert.mockReset().mockResolvedValue({ error: null });
  });

  it('sends only the six item fields and keeps the resource on the phone', async () => {
    mockCallAi.mockImplementation((_task, _input, validate) =>
      Promise.resolve(validate({ cards: [{ ref: 'm1', title: 'Fees bharo', starts_on: '2026-12-16' }] })),
    );
    const made = await makeSuggestions(
      [{ ref: 'm1', source: 'mail', subject: 'Fees', sender: 'College', snippet: 'Pay by 16th', received: '2026-12-14T05:00:00Z', resource: { label: 'College', url: 'https://mail.google.com/mail/u/0/#all/m1' } }],
      '2026-12-14',
    );
    const [task, input] = mockCallAi.mock.calls[0];
    expect(task).toBe('suggest');
    expect(Object.keys(input.items[0]).sort()).toEqual(['received', 'ref', 'sender', 'snippet', 'source', 'subject']);
    expect(made[0]).toMatchObject({ source_kind: 'mail', source_ref: 'm1', resource: { label: 'College' }, status: 'new' });
    expect(mockUpsert.mock.calls[0][1]).toEqual({ onConflict: 'user_id,source_kind,source_ref', ignoreDuplicates: true });
  });

  it('saves nothing when there is nothing to do', async () => {
    mockCallAi.mockImplementation((_t, _i, validate) => Promise.resolve(validate({ cards: [] })));
    const made = await makeSuggestions([{ ref: 'm1', source: 'mail', subject: 's', sender: 'x', snippet: '', received: '', resource: { label: '' } }], '2026-12-14');
    expect(made).toEqual([]);
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});
