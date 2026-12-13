/** The focus timer: its arithmetic, and the screen as Prince uses it. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Alert, type AlertButton } from 'react-native';

import FocusRoute from '../app/more/focus';
import {
  clockText,
  customMinutes,
  isOver,
  leftOf,
  minutesByDay,
  minutesText,
  pauseTimer,
  resumeTimer,
  startTimer,
} from '@/features/focus/logic';
import { clearFocus, flush, loadTimer, pendingCount, saveTimer, settle } from '@/features/focus/store';
import { __notifications } from '../__mocks__/expo-notifications';

type Row = Record<string, unknown>;
const mockRows: Row[] = [];
let mockError: { message: string; code?: string } | null = null;
/** A save that never answers, as on a dead connection. */
let mockHang = false;
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (name: string) => {
      let payload: Row | null = null;
      const run = () => {
        if (name === 'tasks') return { data: [], error: null };
        if (mockError) return { data: null, error: mockError };
        if (payload && mockHang) return new Promise<never>(() => {});
        if (!payload) return { data: [...mockRows], error: null };
        if (!mockRows.some((row) => row.id === payload!.id)) mockRows.push(payload);
        return { data: null, error: null };
      };
      const query = {
        select: () => query,
        upsert(row: Row) {
          payload = row;
          return query;
        },
        is: () => query,
        gte: () => query,
        order: () => query,
        eq: () => query,
        then<A, B>(resolve: (value: ReturnType<typeof run>) => A, reject?: (reason: unknown) => B) {
          return Promise.resolve().then(run).then(resolve, reject);
        },
      };
      return query;
    },
  },
}));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ status: 'signedIn', session: { user: { id: 'me' } } }),
}));
const mockAwake = jest.fn(async (_tag: string) => {});
const mockSleep = jest.fn(async (_tag: string) => {});
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: (tag: string) => mockAwake(tag),
  deactivateKeepAwake: (tag: string) => mockSleep(tag),
}));

jest.setTimeout(30_000);

// 10:00 IST on 14 December 2026.
const NOW = new Date('2026-12-14T04:30:00Z');
const MINUTE = 60_000;

let client: QueryClient;

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const pass = async (ms: number) => {
  await act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
};
const clock = () => screen.getByTestId('focus-clock').props.children;

beforeEach(async () => {
  mockRows.length = 0;
  mockError = null;
  mockHang = false;
  mockAwake.mockClear();
  mockSleep.mockClear();
  await AsyncStorage.clear();
  __notifications.scheduled.clear();
  __notifications.grant();
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

const timer = () => startTimer({ userId: 'me', id: 's1', minutes: 25, taskId: null }, NOW.getTime());

describe('the arithmetic', () => {
  it('works from instants, so time away counts', () => {
    const at = NOW.getTime();
    expect(leftOf(timer(), at + 10 * MINUTE)).toBe(15 * MINUTE);
    expect(leftOf(timer(), at + 90 * MINUTE)).toBe(0);
    expect(isOver(timer(), at + 25 * MINUTE)).toBe(true);
    const paused = pauseTimer(timer(), at + 10 * MINUTE);
    expect(leftOf(paused, at + 500 * MINUTE)).toBe(15 * MINUTE);
    expect(isOver(paused, at + 500 * MINUTE)).toBe(false);
    expect(resumeTimer(paused, at + 500 * MINUTE).endsAt).toBe(at + 515 * MINUTE);
  });

  it('writes times and totals', () => {
    expect([clockText(25 * MINUTE), clockText(61_000), clockText(400), clockText(0)]).toEqual([
      '25:00',
      '01:01',
      '00:01',
      '00:00',
    ]);
    expect([minutesText(0), minutesText(60), minutesText(95)]).toEqual(['0 min', '1 h', '1 h 35 min']);
    expect(['', '0', '181', '2.5', '90'].map(customMinutes)).toEqual([null, null, null, null, 90]);
  });

  it('counts a session on the India date it started', () => {
    const sessions = [
      { minutes: 25, started_at: '2026-12-13T19:00:00Z' },
      { minutes: 15, started_at: '2026-12-13T18:00:00Z' },
    ];
    expect(minutesByDay(sessions, ['2026-12-13', '2026-12-14'])).toEqual([15, 25]);
  });
});

describe('the store', () => {
  it('saves a finished session once, keeping it while offline', async () => {
    await saveTimer(timer());
    expect(await settle()).toBe(false);
    jest.setSystemTime(NOW.getTime() + 60 * MINUTE);
    expect(await settle()).toBe(true);
    expect(await settle()).toBe(false);
    expect(await loadTimer()).toBeNull();

    mockError = { message: 'Network request failed' };
    expect(await flush('me')).toBe(0);
    expect(await pendingCount()).toBe(1);
    mockError = null;
    // Another account's sessions are not this one's to send.
    expect(await flush('someone else')).toBe(0);
    expect(await flush('me')).toBe(1);
    expect(mockRows).toEqual([
      { id: 's1', task_id: null, minutes: 25, started_at: NOW.toISOString() },
    ]);
    expect(await pendingCount()).toBe(0);
  });

  it('reads nothing from a spoiled copy, and forgets all on sign-out', async () => {
    await AsyncStorage.setItem('focus.timer', '{"minutes":"lots"}');
    expect(await loadTimer()).toBeNull();
    await saveTimer(timer());
    await clearFocus();
    expect(await loadTimer()).toBeNull();
  });
});

describe('the screen', () => {
  async function renderScreen() {
    await renderRouter(
      { index: FocusRoute },
      {
        wrapper: ({ children }: PropsWithChildren) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    await waitFor(() => expect(screen.getByTestId('focus-clock')).toBeOnTheScreen());
  }

  it('starts, pauses and resumes, with the alert and the screen kept on only while running', async () => {
    await renderScreen();
    expect(clock()).toBe('25:00');
    expect(mockAwake).not.toHaveBeenCalled();

    await press('focus-start');
    await pass(2 * MINUTE);
    expect(clock()).toBe('23:00');
    expect(mockAwake).toHaveBeenCalledTimes(1);
    expect(__notifications.ids()).toEqual(['focus-end']);

    await press('focus-pause');
    await pass(10 * MINUTE);
    expect(clock()).toBe('23:00');
    expect(mockSleep).toHaveBeenCalledTimes(1);
    expect(__notifications.ids()).toEqual([]);

    await press('focus-resume');
    await pass(MINUTE);
    expect(clock()).toBe('22:00');
    expect(__notifications.ids()).toEqual(['focus-end']);
  });

  it('saves the session when the time is up, and shows it in today’s total', async () => {
    await renderScreen();
    await press('preset-15');
    await press('focus-start');
    await pass(16 * MINUTE);

    await waitFor(() => expect(mockRows).toHaveLength(1));
    expect(mockRows[0]).toMatchObject({ minutes: 15 });
    await waitFor(() => expect(screen.getByLabelText('Aaj 15 minute focus')).toBeOnTheScreen());
    expect(screen.getByTestId('focus-start')).toBeOnTheScreen();
  });

  it('keeps counting while the screen is gone', async () => {
    await saveTimer(timer());
    jest.setSystemTime(NOW.getTime() + 20 * MINUTE);
    await renderScreen();
    expect(clock()).toBe('05:00');
  });

  it('asks before throwing a session away', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await press('focus-start');
    await press('focus-stop');
    const buttons = alert.mock.calls[0][2] as AlertButton[];
    await act(async () => buttons[1].onPress!());

    expect(clock()).toBe('25:00');
    await pass(30 * MINUTE);
    expect(mockRows).toHaveLength(0);
    expect(__notifications.ids()).toEqual([]);
    alert.mockRestore();
  });
});

// Last in the file: the save it leaves hanging holds up every later one.
describe('a save that hangs', () => {
  it('lets the timer be read and changed while a save hangs', async () => {
    mockHang = true;
    await saveTimer({ ...timer(), id: 'stuck' });
    jest.setSystemTime(NOW.getTime() + 60 * MINUTE);
    await settle();
    void flush('me');
    await jest.advanceTimersByTimeAsync(0);
    await saveTimer(timer());
    expect(await loadTimer()).toMatchObject({ id: 's1' });
  });
});
