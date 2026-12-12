/** The Health screen as Prince uses it: in-memory tables and a fake AI. No network. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Alert, type AlertButton } from 'react-native';

import { AiBadResponseError, AiOfflineError, AiQuotaError, AiUnavailableError } from '@/lib/ai';

import HealthRoute from '../app/more/health';
import { createFakeHealthTables } from '../test-utils/fake-health-tables';
import { DENIED_ERROR, NETWORK_ERROR } from '../test-utils/errors';

const mockDb = createFakeHealthTables();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockDb.from(name) },
}));

const mockCallAi = jest.fn();
jest.mock('@/lib/ai', () => ({
  ...jest.requireActual('@/lib/ai'),
  callAi: (...args: unknown[]) => mockCallAi(...args),
}));

// 00:30 IST on 1 December: still 30 November in UTC.
const NOW = new Date('2026-11-30T19:00:00Z');
const EARLIER_TODAY = '2026-11-30T18:35:00.000Z'; // 00:05 IST on 1 December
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

const THALI = {
  items: [
    { name: 'dal', calories: 150 },
    { name: 'roti', calories: 200 },
  ],
  total: 999,
};

let client: QueryClient;

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};
const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const value = (testID: string) => screen.getByTestId(testID).props.value;
const shows = (testID: string, text: string | RegExp) =>
  expect(within(screen.getByTestId(testID)).getByText(text)).toBeOnTheScreen();
const progress = (testID: string) => screen.getByTestId(testID).props.accessibilityValue.now;
const rowIds = () => screen.queryAllByTestId(/^entry-/).map((row) => row.props.testID.slice(6));
const preview = () => screen.queryByTestId('meal-confirm');

async function renderScreen() {
  await renderRouter(
    { index: HealthRoute },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.getByTestId('water-250')).toBeOnTheScreen());
  await waitFor(() => expect(screen.queryByTestId('health-loading')).toBeNull());
}

async function estimate(text: string) {
  await type('meal-text', text);
  await press('meal-estimate');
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
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('totals, goals and list', () => {
  it('starts empty against the goals in the settings', async () => {
    mockDb.settings = { water_goal_ml: 2500, calorie_goal: 1800 };
    await renderScreen();

    expect(screen.getByText('Aaj kuch log nahi hua.')).toBeOnTheScreen();
    shows('water-summary', '0 ml');
    shows('water-summary', '2500 ml ka 0%');
    shows('meal-summary', '0 kcal');
    shows('meal-summary', '1800 kcal ka 0%');
    expect(screen.queryByTestId('water-undo')).toBeNull();
  });

  it('counts only the IST day, lists newest first and hides deleted rows', async () => {
    mockDb.addWater({ ml: 500, logged_at: EARLIER_TODAY });
    mockDb.addWater({ ml: 1000, logged_at: YESTERDAY });
    mockDb.addWater({ ml: 750, logged_at: EARLIER_TODAY, deleted_at: NOW.toISOString() });
    mockDb.addMeal({ description: 'poha', calories: 300, logged_at: NOW.toISOString() });
    mockDb.addMeal({ description: 'raat ka khana', calories: 900, logged_at: YESTERDAY });
    await renderScreen();

    shows('water-summary', '500 ml');
    shows('water-summary', '3000 ml ka 17%');
    expect(progress('water-progress')).toBe(17);
    shows('meal-summary', '300 kcal');
    expect(progress('meal-progress')).toBe(15);
    expect(rowIds()).toEqual(['meal-4', 'water-1']);
    expect(screen.queryByText('raat ka khana')).toBeNull();
  });

  it('says when the water goal is reached and when calories are over', async () => {
    mockDb.settings = { water_goal_ml: 500, calorie_goal: 200 };
    mockDb.addWater({ ml: 750 });
    mockDb.addMeal({ calories: 350 });
    await renderScreen();

    shows('water-summary', 'Goal poora ho gaya.');
    shows('meal-summary', 'Goal se 150 kcal zyada.');
    // The bar stops at full.
    expect(progress('water-progress')).toBe(100);
  });

  it('uses the default goals, and says so, when the settings cannot load', async () => {
    mockDb.failing.add('user_settings');
    await renderScreen();

    shows('water-summary', '3000 ml ka 0%');
    expect(screen.getByText('Goal load nahi hua, abhi default goal dikh raha hai.')).toBeOnTheScreen();
  });

  it('starts a new day at midnight in India', async () => {
    mockDb.addWater({ ml: 500 });
    await renderScreen();
    shows('water-summary', '500 ml');

    await wait(24 * 60 * 60 * 1000);

    await waitFor(() => shows('water-summary', '0 ml'));
    expect(rowIds()).toEqual([]);
  });

  it('offers a retry when the entries cannot load, without crashing', async () => {
    mockDb.addWater({ ml: 500 });
    mockDb.error = { message: 'offline' };
    await renderScreen();

    expect(screen.getByText('Entries load nahi hui.')).toBeOnTheScreen();
    shows('water-summary', '— ml');

    mockDb.error = null;
    await press('health-retry');
    await waitFor(() => shows('water-summary', '500 ml'));
  });
});

describe('water', () => {
  it('adds 250 and 500 ml with one tap', async () => {
    await renderScreen();
    await press('water-250');
    await waitFor(() => shows('water-summary', '250 ml'));
    await wait(1000);
    await press('water-500');

    await waitFor(() => shows('water-summary', '750 ml'));
    shows('water-summary', '3000 ml ka 25%');
    expect(mockDb.water.map((row) => [row.ml, row.deleted_at])).toEqual([
      [250, null],
      [500, null],
    ]);
  });

  it('saves once on a double tap, and again on a later tap', async () => {
    await renderScreen();

    const button = screen.getByTestId('water-250');
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });
    await waitFor(() => shows('water-summary', '250 ml'));
    // The save has finished, but this is still the same double tap.
    await press('water-250');
    expect(mockDb.water).toHaveLength(1);

    await wait(1000);
    await press('water-250');
    await waitFor(() => shows('water-summary', '500 ml'));
    expect(mockDb.water).toHaveLength(2);
  });

  it('undoes the latest glass softly, one tap at a time', async () => {
    mockDb.addWater({ ml: 250, logged_at: EARLIER_TODAY });
    mockDb.addWater({ ml: 500 });
    await renderScreen();

    expect(screen.getByTestId('water-undo')).toHaveTextContent('Undo 500 ml');
    const undo = screen.getByTestId('water-undo');
    await act(async () => {
      void fireEvent.press(undo);
      void fireEvent.press(undo);
    });

    await waitFor(() => shows('water-summary', '250 ml'));
    expect(mockDb.water).toHaveLength(2);
    expect(mockDb.water.map((row) => row.deleted_at !== null)).toEqual([false, true]);

    await wait(1000);
    await press('water-undo');
    await waitFor(() => shows('water-summary', '0 ml'));
    expect(screen.queryByTestId('water-undo')).toBeNull();
  });

  it('says so when saving fails, and a retry after a lost reply does not add twice', async () => {
    await renderScreen();

    mockDb.error = { message: 'offline' };
    await press('water-250');
    await waitFor(() => expect(screen.getByTestId('water-error')).toBeOnTheScreen());
    shows('water-summary', '0 ml');

    mockDb.error = null;
    await wait(1000);
    await press('water-250');
    await waitFor(() => shows('water-summary', '250 ml'));
    expect(screen.queryByTestId('water-error')).toBeNull();
    expect(mockDb.water).toHaveLength(1);

    // Saved on the server, but the phone never heard back: the reload shows it.
    mockDb.loseNextReply = true;
    await wait(1000);
    await press('water-500');
    await waitFor(() => shows('water-summary', '750 ml'));
    expect(screen.queryByTestId('water-error')).toBeNull();
    expect(mockDb.water).toHaveLength(2);
  });

  it('confirms a save while the list is not loaded', async () => {
    mockDb.failing.add('meal_logs');
    mockDb.failing.add('water_logs');
    await renderScreen();
    mockDb.failing.delete('water_logs');

    await press('water-250');

    await waitFor(() => expect(screen.getByText('250 ml save ho gaya')).toBeOnTheScreen());
  });
});

describe('meals by AI estimate', () => {
  it('sends nothing for empty input', async () => {
    await renderScreen();
    await press('meal-estimate');
    await type('meal-text', '  \n ');
    await press('meal-estimate');

    expect(screen.getByTestId('meal-estimate')).toBeDisabled();
    expect(mockCallAi).not.toHaveBeenCalled();
  });

  it('previews an estimate and saves nothing before Confirm', async () => {
    aiReturns(THALI);
    await renderScreen();
    await estimate('  2 roti aur dal ');

    await waitFor(() => expect(preview()).toBeOnTheScreen());
    expect(mockCallAi).toHaveBeenCalledWith(
      'estimate_meal',
      { text: '2 roti aur dal' },
      expect.any(Function),
    );
    expect(screen.getByText('Estimate (AI ka andaaza). Abhi saved nahi hai.')).toBeOnTheScreen();
    shows('meal-preview', 'dal · 150 kcal');
    shows('meal-preview', 'roti · 200 kcal');
    // The items added up, not the model's 999.
    shows('meal-preview', '~350 kcal');
    expect(mockDb.writes()).toEqual([]);
    shows('meal-summary', '0 kcal');

    await press('meal-confirm');

    await waitFor(() => shows('meal-summary', '350 kcal'));
    expect(mockDb.meals).toMatchObject([
      { description: '2 roti aur dal', calories: 350, estimated: true, deleted_at: null },
    ]);
    expect(preview()).toBeNull();
    expect(value('meal-text')).toBe('');
    expect(screen.getByText('Estimate · 12:30 AM')).toBeOnTheScreen();
  });

  it('saves once when Confirm is tapped twice', async () => {
    aiReturns(THALI);
    await renderScreen();
    await estimate('thali');
    await waitFor(() => expect(preview()).toBeOnTheScreen());

    const button = screen.getByTestId('meal-confirm');
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });

    await waitFor(() => expect(preview()).toBeNull());
    expect(mockDb.writes()).toHaveLength(1);
    expect(mockDb.meals).toHaveLength(1);
  });

  it('asks only once when Estimate is tapped twice', async () => {
    aiReturns(THALI);
    await renderScreen();
    await type('meal-text', 'thali');

    const button = screen.getByTestId('meal-estimate');
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });

    expect(mockCallAi).toHaveBeenCalledTimes(1);
  });

  it('saves nothing on Cancel and keeps the text', async () => {
    aiReturns(THALI);
    await renderScreen();
    await estimate('thali');
    await waitFor(() => expect(preview()).toBeOnTheScreen());

    await press('meal-cancel');

    expect(preview()).toBeNull();
    expect(value('meal-text')).toBe('thali');
    expect(mockDb.writes()).toEqual([]);
  });

  it('keeps the preview when saving fails, and a retry does not duplicate', async () => {
    aiReturns(THALI);
    await renderScreen();
    await estimate('thali');
    await waitFor(() => expect(preview()).toBeOnTheScreen());

    mockDb.loseNextReply = true;
    await press('meal-confirm');
    await waitFor(() => expect(screen.getByTestId('meal-save-error')).toBeOnTheScreen());
    shows('meal-preview', '~350 kcal');

    await press('meal-confirm');
    await waitFor(() => expect(preview()).toBeNull());
    expect(mockDb.meals).toHaveLength(1);
    expect(value('meal-text')).toBe('');
  });

  it.each([
    ['not an object', 'roti'],
    ['missing items', { total: 80 }],
    ['negative', { items: [{ name: 'roti', calories: -80 }], total: 80 }],
    ['huge', { items: [{ name: 'roti', calories: 1e9 }], total: 1e9 }],
    ['null', null],
  ])('shows a friendly error and saves nothing when the answer is %s', async (_name, raw) => {
    aiReturns(raw);
    await renderScreen();
    await estimate('thali');

    await waitFor(() =>
      expect(screen.getByTestId('meal-message')).toHaveTextContent(/AI ka jawab samajh nahi aaya/),
    );
    expect(preview()).toBeNull();
    expect(value('meal-text')).toBe('thali');
    expect(mockDb.writes()).toEqual([]);
  });

  it('says when no food was found', async () => {
    aiReturns({ items: [], total: 0 });
    await renderScreen();
    await estimate('hello');

    await waitFor(() =>
      expect(screen.getByTestId('meal-message')).toHaveTextContent(/Khana samajh nahi aaya/),
    );
    expect(preview()).toBeNull();
    expect(value('meal-text')).toBe('hello');
  });

  it.each([
    ['offline', new AiOfflineError()],
    ['over quota', new AiQuotaError()],
    ['unavailable', new AiUnavailableError()],
  ])('keeps the text when AI is %s, and calories can be typed in', async (_name, error) => {
    mockCallAi.mockRejectedValue(error);
    await renderScreen();
    await estimate('thali');

    await waitFor(() =>
      expect(screen.getByTestId('meal-message')).toHaveTextContent(new RegExp(error.message)),
    );
    expect(value('meal-text')).toBe('thali');

    await press('meal-manual');
    expect(screen.getByTestId('meal-save')).toBeDisabled();
    await type('meal-calories', '600');
    await press('meal-save');

    await waitFor(() => shows('meal-summary', '600 kcal'));
    expect(mockDb.meals).toMatchObject([{ description: 'thali', calories: 600, estimated: false }]);
    expect(value('meal-text')).toBe('');
    expect(screen.queryByText(/^Estimate ·/)).toBeNull();
  });

  it('ignores an AI answer that arrives after switching to typing calories', async () => {
    let answer: () => void = () => {};
    mockCallAi.mockImplementation(
      (_task, _input, validate) => new Promise((resolve) => (answer = () => resolve(validate(THALI)))),
    );
    await renderScreen();
    await estimate('thali');
    expect(screen.getByTestId('meal-estimate')).toBeDisabled();

    await press('meal-manual');
    await type('meal-calories', '5');
    await act(async () => answer());

    expect(preview()).toBeNull();
    expect(value('meal-calories')).toBe('5');
  });
});

describe('typing calories', () => {
  it.each(['', '0', '-5', 'abc', '9999'])('refuses to save "%s"', async (calories) => {
    await renderScreen();
    await type('meal-text', 'thali');
    await press('meal-manual');
    await type('meal-calories', calories);

    expect(screen.getByTestId('meal-save')).toBeDisabled();
    await press('meal-save');
    expect(mockDb.writes()).toEqual([]);
  });

  it('needs to know what was eaten', async () => {
    await renderScreen();
    await press('meal-manual');
    await type('meal-calories', '300');

    expect(screen.getByTestId('meal-save')).toBeDisabled();
    await type('meal-text', 'samosa');
    expect(screen.getByTestId('meal-save')).toBeEnabled();
  });

  it('keeps what was typed when saving fails, and saves once on a double tap', async () => {
    await renderScreen();
    await type('meal-text', 'samosa');
    await press('meal-manual');
    await type('meal-calories', '300');

    mockDb.error = { message: 'offline' };
    await press('meal-save');
    await waitFor(() => expect(screen.getByTestId('meal-save-error')).toBeOnTheScreen());
    expect(value('meal-text')).toBe('samosa');
    expect(value('meal-calories')).toBe('300');

    mockDb.error = null;
    const button = screen.getByTestId('meal-save');
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });

    await waitFor(() => shows('meal-summary', '300 kcal'));
    expect(mockDb.meals).toHaveLength(1);
    expect(mockCallAi).not.toHaveBeenCalled();
  });
});

describe('deleting from the list', () => {
  it('asks first, then only sets deleted_at', async () => {
    let buttons: AlertButton[] = [];
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, shown) => {
      buttons = shown ?? [];
    });
    mockDb.addMeal({ description: 'samosa', calories: 260 });
    mockDb.addWater({ ml: 500, logged_at: EARLIER_TODAY });
    await renderScreen();

    await press('delete-meal-1');
    expect(mockDb.writes()).toEqual([]);
    await act(async () => buttons[1].onPress!());
    await waitFor(() => expect(screen.queryByText('samosa')).toBeNull());

    await press('delete-water-2');
    await act(async () => buttons[1].onPress!());
    await waitFor(() => shows('water-summary', '0 ml'));

    expect(mockDb.meals[0].deleted_at).not.toBeNull();
    expect(mockDb.water[0].deleted_at).not.toBeNull();
  });

  it('does not blame the internet when the server refuses water or a meal', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    aiReturns(THALI);
    await renderScreen();
    await estimate('thali');
    await waitFor(() => expect(preview()).toBeOnTheScreen());
    mockDb.error = DENIED_ERROR;

    await press('meal-confirm');
    await waitFor(() =>
      expect(screen.getByTestId('meal-save-error')).toHaveTextContent(/code 42501/),
    );
    await press('water-250');
    await waitFor(() => expect(screen.getByTestId('water-error')).toHaveTextContent(/code 42501/));

    expect(screen.queryByText(/[Ii]nternet/)).toBeNull();
    shows('meal-preview', '~350 kcal');
  });

  it('brings the entry back and says so when deleting fails', async () => {
    mockDb.addWater({ ml: 500 });
    await renderScreen();

    mockDb.error = NETWORK_ERROR;
    await press('water-undo');

    await waitFor(() =>
      expect(screen.getByText('Delete nahi hua. Internet check karo.')).toBeOnTheScreen(),
    );
    shows('water-summary', '500 ml');
  });
});
