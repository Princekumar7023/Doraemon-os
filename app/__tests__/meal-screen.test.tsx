/** A meal priced from the food table, on the Calories screen. In-memory tables, a fake AI, no network. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';

import { findFood, kcalFor } from '@/features/health/foods';
import { AiBadResponseError } from '@/lib/ai';

import CaloriesRoute from '../app/more/calories';
import { createFakeHealthTables } from '../test-utils/fake-health-tables';

const mockDb = createFakeHealthTables();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockDb.from(name) },
}));

const mockCallAi = jest.fn();
jest.mock('@/lib/ai', () => ({
  ...jest.requireActual('@/lib/ai'),
  callAi: (...args: unknown[]) => mockCallAi(...args),
}));

jest.mock('@expo/ui/community/datetime-picker', () => ({
  __esModule: true,
  default: () => null,
}));

// 00:30 IST on 1 December: still 30 November in UTC.
const NOW = new Date('2026-11-30T19:00:00Z');
const YESTERDAY = '2026-11-30T18:00:00.000Z'; // 23:30 IST on 30 November

/** Answers like the real `callAi`: runs the app's validator over what the model sent. */
const aiReturns = (raw: unknown) =>
  mockCallAi.mockImplementation(async (_task, _input, validate) => {
    try {
      return validate(raw);
    } catch {
      throw new AiBadResponseError();
    }
  });

const meal = (...items: Record<string, unknown>[]) => ({ items, total: 1 });
const ROTI = { name: 'roti', qty: 2, unit: 'piece', grams: 500, calories: 999 };
const DAL = { name: 'dal', qty: 1, unit: 'katori', grams: 500, calories: 999 };
const RICE = { name: 'chawal', qty: 1, unit: 'plate', grams: 500, calories: 999 };
const UNKNOWN = { name: 'zunka special', qty: 1, unit: 'plate', grams: 200, calories: 300 };

const kcal = (name: string, grams: number) => kcalFor(findFood(name)!, grams);
const ROTI_KCAL = kcal('roti', 80);
const DAL_KCAL = kcal('dal', 150);
const RICE_KCAL = kcal('rice', 250);
const THALI_KCAL = ROTI_KCAL + DAL_KCAL + RICE_KCAL;

let client: QueryClient;

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};
const value = (testID: string) => screen.getByTestId(testID).props.value;
const shows = (testID: string, text: string | RegExp) =>
  expect(within(screen.getByTestId(testID)).getByText(text)).toBeOnTheScreen();
/** The line under an item: how much, and where its calories came from. */
const portion = (index: number, text: string | RegExp) =>
  expect(screen.getByTestId(`item-portion-${index}`)).toHaveTextContent(text);
const preview = () => screen.queryByTestId('meal-confirm');

async function renderScreen() {
  await renderRouter(
    { index: CaloriesRoute },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.getByTestId('meal-text')).toBeOnTheScreen());
  await waitFor(() => expect(screen.queryByTestId('health-loading')).toBeNull());
}

async function estimate(text: string) {
  await type('meal-text', text);
  await press('meal-estimate');
}

async function propose(raw: unknown, text = '2 roti, 1 katori dal, 1 plate chawal') {
  aiReturns(raw);
  await renderScreen();
  await estimate(text);
  await waitFor(() => expect(preview()).toBeOnTheScreen());
}

async function confirm() {
  await press('meal-confirm');
  await waitFor(() => expect(preview()).toBeNull());
}

beforeEach(() => {
  mockDb.reset();
  mockCallAi.mockReset();
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

describe('calories from the table', () => {
  it('shows each item’s grams, portion and source, and ignores the AI’s numbers', async () => {
    await propose(meal(ROTI, DAL, RICE));

    shows('meal-preview', 'Table se hisaab. Abhi saved nahi hai.');
    shows('meal-preview', `roti · ${ROTI_KCAL} kcal`);
    shows('meal-preview', `dal · ${DAL_KCAL} kcal`);
    shows('meal-preview', `~${THALI_KCAL} kcal`);
    portion(0, '2 piece · 80 g · table se: Roti (chapati)');
    portion(1, '1 katori · 150 g · table se: Dal (cooked, tadka)');
    portion(2, '1 plate · 250 g · table se: Chawal (cooked rice)');
    expect(screen.queryByText(/andaza/)).toBeNull();
    expect(mockDb.writes()).toEqual([]);
  });

  it('saves the grams and source with the meal, and not as an estimate', async () => {
    await propose(meal(ROTI, DAL));
    await confirm();

    expect(mockDb.meals).toMatchObject([
      {
        calories: ROTI_KCAL + DAL_KCAL,
        estimated: false,
        items: [
          { name: 'roti', grams: 80, calories: ROTI_KCAL, source: 'table', unit: 'piece', qty: 2 },
          { name: 'dal', grams: 150, calories: DAL_KCAL, source: 'table' },
        ],
      },
    ]);
  });

  it('gives the same calories for the same text a second time', async () => {
    await propose(meal(ROTI, DAL, RICE));
    await confirm();
    // The model guesses differently this time.
    aiReturns(meal({ ...ROTI, calories: 1 }, { ...DAL, calories: 2000 }, RICE));
    await estimate('2 roti, 1 katori dal, 1 plate chawal');
    await waitFor(() => expect(preview()).toBeOnTheScreen());
    await confirm();

    expect(mockDb.meals.map((row) => row.calories)).toEqual([THALI_KCAL, THALI_KCAL]);
  });

  it('labels a food the table lacks as the AI’s andaza', async () => {
    await propose(meal(ROTI, UNKNOWN), '2 roti aur zunka special');

    shows('meal-preview', 'Estimate (AI ka andaaza). Abhi saved nahi hai.');
    portion(0, /table se/);
    portion(1, '1 plate · 200 g · andaza (AI)');
    shows('meal-preview', `~${ROTI_KCAL + 300} kcal`);
    await confirm();

    expect(mockDb.meals).toMatchObject([
      {
        calories: ROTI_KCAL + 300,
        estimated: true,
        items: [{ source: 'table' }, { source: 'ai', grams: 200, calories: 300 }],
      },
    ]);
  });
});

describe('changing a portion', () => {
  it('recalculates the item and the total for another size', async () => {
    await propose(meal(ROTI, DAL));

    await press('item-size-1-large');

    const large = kcal('dal', 200);
    portion(1, /^1 large katori · 200 g/);
    shows('meal-preview', `dal · ${large} kcal`);
    shows('meal-preview', `~${ROTI_KCAL + large} kcal`);
    expect(value('item-grams-1')).toBe('200');
    await confirm();
    expect(mockDb.meals).toMatchObject([
      { calories: ROTI_KCAL + large, items: [{ grams: 80 }, { grams: 200, calories: large }] },
    ]);
  });

  it('recalculates from typed grams', async () => {
    await propose(meal(DAL));

    await type('item-grams-0', '300');

    shows('meal-preview', `~${kcal('dal', 300)} kcal`);
    await confirm();
    expect(mockDb.meals).toMatchObject([{ calories: kcal('dal', 300), items: [{ grams: 300 }] }]);
  });

  it.each(['', '0', '-50', '9999'])('saves nothing while the grams are "%s"', async (grams) => {
    await propose(meal(ROTI, DAL));

    await type('item-grams-0', grams);
    await press('meal-confirm');

    shows('meal-preview', 'Har item ke grams 1 se 5000 ke beech likho.');
    expect(mockDb.writes()).toEqual([]);
    expect(value('item-grams-0')).toBe(grams);
  });

  it('will not save more than 5000 kcal in one meal', async () => {
    await propose(meal(ROTI, DAL));

    await type('item-grams-0', '5000');
    await press('meal-confirm');

    shows('meal-preview', /Total 1 se 5000 ke beech/);
    expect(mockDb.writes()).toEqual([]);
  });

  it('keeps every item: an unknown one with no estimate waits for calories', async () => {
    await propose(meal(ROTI, { name: 'zunka special', qty: 1, unit: 'plate' }));

    expect(value('item-name-1')).toBe('zunka special');
    await press('meal-confirm');
    expect(mockDb.writes()).toEqual([]);

    await type('item-calories-1', '250');
    shows('meal-preview', `~${ROTI_KCAL + 250} kcal`);
    await confirm();
    expect(mockDb.meals).toMatchObject([
      { calories: ROTI_KCAL + 250, items: [{ source: 'table' }, { source: 'manual' }] },
    ]);
  });

  it('fills an added item from the table', async () => {
    await propose(meal(ROTI));

    await press('meal-edit-items');
    await press('item-add');
    await type('item-name-1', 'dahi');

    portion(1, /table se: Dahi/);
    expect(Number(value('item-calories-1'))).toBeGreaterThan(0);
  });
});

describe('what cannot go wrong', () => {
  it('does not ask the AI about empty text', async () => {
    await renderScreen();
    await estimate('   ');

    expect(mockCallAi).not.toHaveBeenCalled();
    expect(mockDb.writes()).toEqual([]);
  });

  it.each([
    ['a zero portion', meal({ name: 'roti', qty: 0, unit: 'piece' })],
    ['a negative portion', meal(ROTI, { name: 'dal', qty: -1, unit: 'katori' })],
    ['negative grams', meal({ name: 'zunka', qty: 1, grams: -5, calories: 100 })],
    ['a quantity as text', meal({ name: 'roti', qty: 'two' })],
    ['a nameless item', meal(ROTI, { qty: 1 })],
  ])('saves nothing for %s from the AI', async (_name, raw) => {
    aiReturns(raw);
    await renderScreen();
    await estimate('khana');

    await waitFor(() => expect(screen.getByTestId('meal-message')).toBeOnTheScreen());
    expect(screen.getByText(/AI ka jawab samajh nahi aaya/)).toBeOnTheScreen();
    expect(preview()).toBeNull();
    expect(value('meal-text')).toBe('khana');
    expect(mockDb.writes()).toEqual([]);
  });

  it('keeps the text and the changed portion when saving fails, and retries once', async () => {
    await propose(meal(ROTI, DAL));
    await press('item-size-1-large');

    mockDb.loseNextReply = true;
    await press('meal-confirm');
    await waitFor(() => expect(screen.getByTestId('meal-save-error')).toBeOnTheScreen());

    shows('meal-preview', '2 roti, 1 katori dal, 1 plate chawal');
    expect(value('item-grams-1')).toBe('200');
    await confirm();
    expect(mockDb.meals).toHaveLength(1);
  });

  it('saves once when Confirm is tapped twice', async () => {
    await propose(meal(ROTI, DAL));

    const button = screen.getByTestId('meal-confirm');
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });

    await waitFor(() => expect(preview()).toBeNull());
    expect(mockDb.writes()).toHaveLength(1);
    expect(mockDb.meals).toHaveLength(1);
  });

  it('counts the meal in today’s total by the IST day', async () => {
    mockDb.addMeal({ description: 'raat ka khana', calories: 900, logged_at: YESTERDAY });
    await propose(meal(ROTI));
    await confirm();

    await waitFor(() => shows('meal-summary', `${ROTI_KCAL} kcal`));
  });

  it('still saves the meal before the items column exists', async () => {
    mockDb.noItemsColumn = true;
    await propose(meal(ROTI, DAL));
    await confirm();

    expect(mockDb.meals).toMatchObject([{ calories: ROTI_KCAL + DAL_KCAL }]);
    expect(mockDb.meals[0].items).toBeUndefined();
  });
});
