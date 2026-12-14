/**
 * Opening the app for real: the real routes, auth and gate, with motion on as on a phone and the
 * network down. The mock of Reanimated reads a style only while rendering, so a page that starts
 * hidden and waits for an animation or a focus event shows up here as not visible.
 */
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';
import * as SplashScreen from 'expo-splash-screen';

jest.setTimeout(30_000);

process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://dummy.supabase.invalid';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'sb_publishable_dummy';

jest.mock('@/theme/useMotion', () => ({ useMotion: () => true }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  setOptions: jest.fn(),
  hide: jest.fn(),
}));
jest.mock('react-native-reanimated', () => {
  const mock = jest.requireActual('react-native-reanimated/mock');
  const { useState } = jest.requireActual('react');
  return {
    __esModule: true,
    ...mock,
    useSharedValue: (init: unknown) => useState(() => mock.useSharedValue(init))[0],
  };
});

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const hide = SplashScreen.hide as jest.Mock;
const session = JSON.stringify({
  access_token: 'header.payload.signature',
  refresh_token: 'refresh',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4_000_000_000,
  user: { id: 'u1', email: 'owner@example.com' },
});

const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

/** The picture loads, the native splash lifts, and the copy fades, as on a phone. */
async function lift() {
  const copy = within(screen.getByTestId('launch-screen'));
  await fireEvent(copy.getByTestId('mascot-happy'), 'loadEnd');
  await pass(50);
  await pass(150);
  await pass(300);
}

let warn: jest.SpyInstance;
let error: jest.SpyInstance;

beforeEach(() => {
  store.clear();
  hide.mockClear();
  global.fetch = jest.fn(async () => {
    throw new TypeError('Network request failed');
  }) as unknown as typeof fetch;
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  error = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  await pass(60_000);
  jest.useRealTimers();
  warn.mockRestore();
  error.mockRestore();
});

it('shows Home, fully visible, as the splash lifts', async () => {
  store.set('doraemon-auth', session);
  await renderRouter('./app');
  await pass(100);
  await lift();

  expect(hide).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('launch-screen')).toBeNull();
  expect(screen.getByRole('header', { name: /^(Good (morning|afternoon|evening)|Namaste)$/ })).toBeVisible();
  // The cards too, whatever they have to say with the network down: none waits to be faded in.
  expect(screen.getByTestId(/^home-tasks(-loading|-error)?$/)).toBeVisible();
  expect(screen.getByTestId(/^(brief-tasks(-loading)?|home-stats-error)$/)).toBeVisible();
  expect(screen.getByTestId('home-chip-health')).toBeVisible();
});

it('shows sign-in, fully visible, when there is no session', async () => {
  await renderRouter('./app');
  await pass(100);
  await lift();

  expect(hide).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('launch-screen')).toBeNull();
  expect(screen.getByLabelText('Email')).toBeVisible();
  expect(screen.getByTestId('sign-in')).toBeVisible();
});

it('opens sign-in after 4 seconds when the stored session cannot be read at all', async () => {
  const read = SecureStore.getItemAsync as jest.Mock;
  const original = read.getMockImplementation()!;
  read.mockImplementation(() => new Promise(() => {}));
  try {
    await renderRouter('./app');
    await pass(3900);
    expect(screen.queryByLabelText('Email')).toBeNull();

    await pass(600);
    // And the two frames before the splash lifts.
    await pass(50);
    expect(screen.getByLabelText('Email')).toBeVisible();
    expect(hide).toHaveBeenCalled();
    expect(screen.queryByTestId('tab-Home')).toBeNull();
  } finally {
    read.mockImplementation(original);
  }
});
