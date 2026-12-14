/**
 * The real routes and the real Supabase client, with the network down.
 * Nothing here needs a Supabase project: the URL and key are dummies and fetch always fails.
 */
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';
import { glows } from '../test-utils/glows';

// The first test compiles every route, which takes longer than 5 s on a cold Jest cache.
jest.setTimeout(30_000);

process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://dummy.supabase.invalid';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'sb_publishable_dummy';

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const offlineFetch = jest.fn(async () => {
  throw new TypeError('Network request failed');
});

function storeExpiredSession() {
  store.set(
    'doraemon-auth',
    JSON.stringify({
      access_token: 'header.payload.signature',
      refresh_token: 'refresh',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: 1,
      user: { id: 'u1', email: 'owner@example.com' },
    }),
  );
}

const TABS = ['Home', 'Tasks', 'Money', 'Assistant', 'More'];
const MORE = ['Notes', 'Health', 'Habits', 'Focus', 'Learn', 'News', 'Suggestions', 'Settings'];
const tabLabels = () => screen.getAllByTestId(/^tab-/).map((tab) => tab.props.testID.slice(4));
// The visible text of each tab button, not just its testID.
const expectTabText = () =>
  TABS.forEach((label) => expect(within(screen.getByTestId(`tab-${label}`)).getByText(label)).toBeOnTheScreen());
const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};

// supabase-js retries a failed refresh with backoff for up to 30 s; run those timers out.
const drainRetries = () => act(async () => void (await jest.advanceTimersByTimeAsync(60_000)));

let warn: jest.SpyInstance;
let error: jest.SpyInstance;

beforeEach(() => {
  store.clear();
  offlineFetch.mockClear();
  global.fetch = offlineFetch as unknown as typeof fetch;
  // The client logs the unreachable server; that is expected here.
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  error = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  await drainRetries();
  jest.useRealTimers();
  warn.mockRestore();
  error.mockRestore();
});

it('opens the tab shell offline with a stored, expired session', async () => {
  storeExpiredSession();
  await renderRouter('./app');

  await waitFor(() => expect(screen.getByTestId('tab-Home')).toBeOnTheScreen());
  expect(tabLabels()).toEqual(TABS);
  expectTabText();

  // Still signed in after the refresh attempts have all failed.
  await drainRetries();
  expect(offlineFetch).toHaveBeenCalled();
  expect(tabLabels()).toEqual(TABS);
  expect(store.has('doraemon-auth')).toBe(true);
});

it('can open every tab', async () => {
  storeExpiredSession();
  await renderRouter('./app');
  await waitFor(() => expect(screen.getByTestId('tab-Home')).toBeOnTheScreen());

  for (const [tab, path] of [
    ['Tasks', '/tasks'],
    ['Money', '/money'],
    ['Assistant', '/assistant'],
    ['More', '/more'],
    ['Home', '/'],
  ]) {
    await press(`tab-${tab}`);
    expect(screen).toHavePathname(path);
  }
});

it('shows the robot face on the Assistant tab, dark-backed when selected', async () => {
  storeExpiredSession();
  await renderRouter('./app');
  await waitFor(() => expect(screen.getByTestId('tab-Home')).toBeOnTheScreen());

  const tab = screen.getByTestId('tab-Assistant');
  expect(tab.props.accessibilityLabel).toBe('Assistant');
  expect(within(tab).queryByTestId('assistant-face-backing')).toBeNull();
  // Unselected it is the whole head; the selected crop's flat bottom edge would show on the bar.
  const picture = () =>
    JSON.stringify(within(screen.getByTestId('tab-Assistant')).getByTestId('assistant-face').props.source);
  expect(picture()).toContain('tab-face-idle.png');

  await press('tab-Assistant');
  expect(within(screen.getByTestId('tab-Assistant')).getByTestId('assistant-face-backing')).toBeOnTheScreen();
  expect(picture()).toContain('tab-face.png');
  // The other tabs keep their line icons.
  expect(within(screen.getByTestId('tab-Home')).queryByTestId('assistant-face')).toBeNull();
});

it('lists the More screens and opens each one', async () => {
  storeExpiredSession();
  await renderRouter('./app', { initialUrl: '/more' });
  await waitFor(() => expect(screen.getByTestId('more-Notes')).toBeOnTheScreen());

  expect(screen.getAllByTestId(/^more-/).map((row) => row.props.testID.slice(5))).toEqual(MORE);

  const { router } = require('expo-router');
  for (const name of MORE) {
    await press(`more-${name}`);
    expect(screen).toHavePathname(`/more/${name.toLowerCase()}`);
    await act(async () => router.back());
  }
});

it('signs out from Settings while offline', async () => {
  storeExpiredSession();
  await renderRouter('./app', { initialUrl: '/more/settings' });
  await waitFor(() => expect(screen.getByText('owner@example.com')).toBeOnTheScreen());
  await drainRetries();

  await press('sign-out');
  await drainRetries();

  await waitFor(() => expect(screen.getByLabelText('Email')).toBeOnTheScreen());
  expect(store.size).toBe(0);
});

it('shows only email and password when signed out, with no sign up', async () => {
  await renderRouter('./app');

  await waitFor(() => expect(screen.getByLabelText('Email')).toBeOnTheScreen());
  expect(screen.getByLabelText('Password')).toBeOnTheScreen();
  expect(screen.queryByText(/sign ?up|register|create (an )?account|forgot/i)).toBeNull();
  expect(screen.queryByTestId('tab-Home')).toBeNull();
});

it.each(['/tasks', '/more', '/more/settings', '/more/notes'])(
  'keeps %s behind sign-in',
  async (path) => {
    await renderRouter('./app', { initialUrl: path });
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeOnTheScreen());
    expect(screen.queryByTestId('tab-Home')).toBeNull();
    expect(screen.queryByTestId('sign-out')).toBeNull();
  },
);

it('says the server is unreachable when signing in offline', async () => {
  await renderRouter('./app');
  await waitFor(() => expect(screen.getByLabelText('Email')).toBeOnTheScreen());

  await fireEvent.changeText(screen.getByLabelText('Email'), 'owner@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'password123');
  await press('sign-in');
  await drainRetries();

  await waitFor(() =>
    expect(screen.getByText('Server tak nahi pahunch paaye. Internet check karo.')).toBeOnTheScreen(),
  );
});

it('asks for both fields before calling the server', async () => {
  await renderRouter('./app');
  await waitFor(() => expect(screen.getByLabelText('Email')).toBeOnTheScreen());

  await press('sign-in');

  expect(screen.getByText('Email aur password dono likho.')).toBeOnTheScreen();
  expect(offlineFetch).not.toHaveBeenCalled();
});

it('glows only on the sign-in button when signed out', async () => {
  await renderRouter('./app');
  await waitFor(() => expect(screen.getByLabelText('Email')).toBeOnTheScreen());
  expect(glows()).toHaveLength(1);
});
