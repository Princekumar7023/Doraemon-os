/** Settings > Connections: Expo Go says it needs the APK; mail is off by default; the help text is exact. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { resetGoogle } from '@/features/google/connection';
import { ConnectionsSection } from '@/features/google/ConnectionsSection';
import { GoogleBanner } from '@/features/google/GoogleBanner';
import { readGooglePrefs } from '@/features/google/prefs';

jest.setTimeout(30_000);

let mockNative: unknown = null;
jest.mock('@/features/google/native', () => ({ googleLibrary: () => mockNative, resetGoogleLibrary: () => {} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

let client: QueryClient | null = null;

async function show(node: React.ReactNode) {
  // Cleared after each test: a cache timer left running keeps the Jest worker alive.
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  await render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

afterEach(() => client?.clear());

beforeEach(async () => {
  mockNative = null;
  resetGoogle();
  await AsyncStorage.clear();
});

it('in Expo Go says "Ye APK mein chalega" and cannot connect, without crashing', async () => {
  await show(<ConnectionsSection />);
  expect(screen.getByTestId('google-unavailable')).toHaveTextContent(/Ye APK mein chalega/);
  expect(screen.getByTestId('google-connect')).toBeDisabled();
});

it('has mail suggestions off by default, calendar on, and says exactly what leaves the phone', async () => {
  await show(<ConnectionsSection />);
  await waitFor(() => expect(screen.getByTestId('google-mail')).toBeOnTheScreen());
  expect(screen.getByTestId('google-mail')).not.toBeChecked();
  expect(screen.getByTestId('google-calendar')).toBeChecked();
  const help = screen.getByTestId('google-privacy');
  expect(help).toHaveTextContent(/subject, sender aur 300 character ka snippet AI ko/);
  expect(help).toHaveTextContent(/Poora mail kabhi nahi; OTP, bank, card, payment aur password wale mail\s+kabhi nahi/);

  await fireEvent.press(screen.getByTestId('google-mail'));
  await waitFor(() => expect(screen.getByTestId('google-mail')).toBeChecked());
  expect((await readGooglePrefs()).mailSuggestions).toBe(true);
});

it('an expired connection shows the calm reconnect banner', async () => {
  resetGoogle({ status: 'expired', email: 'me@example.com' });
  await show(
    <>
      <ConnectionsSection />
      <GoogleBanner />
    </>,
  );
  expect(screen.getByTestId('google-expired')).toHaveTextContent(/Google se dobara jodo/);
  expect(screen.getByTestId('google-reconnect')).toBeOnTheScreen();
  expect(screen.getByTestId('google-connect')).toHaveTextContent('Google se dobara jodo');
});
