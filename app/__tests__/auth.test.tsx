import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import type { PropsWithChildren } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { AuthProvider, useAuth } from '@/lib/auth';

type Listener = (event: string, session: unknown) => void;
let mockListener: Listener;
const mockAuth = {
  onAuthStateChange: jest.fn((listener: Listener) => {
    mockListener = listener;
    return { data: { subscription: { unsubscribe: jest.fn() } } };
  }),
  signInWithPassword: jest.fn(),
  signOut: jest.fn(),
  startAutoRefresh: jest.fn(),
  stopAutoRefresh: jest.fn(),
};

jest.mock('@/lib/supabase', () => ({
  AUTH_STORAGE_KEY: 'doraemon-auth',
  isSupabaseConfigured: true,
  get supabase() {
    return { auth: mockAuth };
  },
}));

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const session = { access_token: 'at', refresh_token: 'rt', expires_at: 1, user: { email: 'a@b.co' } };

let client: QueryClient;
function wrapper({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
const setup = () => renderHook(() => useAuth(), { wrapper });

beforeEach(() => {
  store.clear();
  jest.clearAllMocks();
  client = new QueryClient();
  mockAuth.signOut.mockResolvedValue({ error: null });
});

afterEach(() => client.clear());

it('is signedOut when there is no session', async () => {
  const { result } = await setup();
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  expect(result.current.session).toBeNull();
});

it('stays signed in when offline startup cannot refresh an expired session', async () => {
  store.set('doraemon-auth', JSON.stringify(session));
  const { result } = await setup();
  await waitFor(() => expect(result.current.status).toBe('signedIn'));

  // This is what supabase-js reports when the refresh request cannot reach the server.
  await act(() => mockListener('INITIAL_SESSION', null));

  expect(result.current.status).toBe('signedIn');
});

it('treats a corrupted stored session as signed out', async () => {
  store.set('doraemon-auth', '{not json');
  const { result } = await setup();
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
});

it('follows a SIGNED_IN event', async () => {
  const { result } = await setup();
  await waitFor(() => expect(result.current.status).toBe('signedOut'));

  await act(() => mockListener('SIGNED_IN', session));

  expect(result.current.status).toBe('signedIn');
  expect(result.current.session).toEqual(session);
});

it('clears the query cache on SIGNED_OUT', async () => {
  store.set('doraemon-auth', JSON.stringify(session));
  const { result } = await setup();
  await waitFor(() => expect(result.current.status).toBe('signedIn'));
  client.setQueryData(['tasks'], [{ id: '1' }]);

  await act(() => mockListener('SIGNED_OUT', null));

  expect(result.current.status).toBe('signedOut');
  expect(client.getQueryData(['tasks'])).toBeUndefined();
});

it('does not let a slow storage read undo a SIGNED_OUT', async () => {
  let release!: (value: string) => void;
  jest
    .mocked(SecureStore.getItemAsync)
    .mockImplementationOnce(() => new Promise<string>((resolve) => (release = resolve)));
  const { result } = await setup();
  expect(result.current.status).toBe('loading');

  await act(() => mockListener('SIGNED_OUT', null));
  await act(async () => release(JSON.stringify(session)));

  expect(result.current.status).toBe('signedOut');
});

describe('signIn', () => {
  const signIn = async () => {
    const { result } = await setup();
    await waitFor(() => expect(result.current.status).toBe('signedOut'));
    let outcome: { error: string | null } | undefined;
    await act(async () => {
      outcome = await result.current.signIn(' a@b.co ', 'secret');
    });
    return outcome;
  };

  it('passes the trimmed email and returns no error on success', async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: null });
    expect(await signIn()).toEqual({ error: null });
    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.co', password: 'secret' });
  });

  it('reports a bad password', async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      error: { name: 'AuthApiError', status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' },
    });
    expect(await signIn()).toEqual({ error: 'Invalid email or password' });
  });

  it('does not blame the password when the network is down', async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      error: { name: 'AuthRetryableFetchError', status: 0, message: 'Network request failed' },
    });
    expect(await signIn()).toEqual({ error: 'Cannot reach the server. Check your internet connection.' });
  });

  it('returns an error instead of throwing', async () => {
    mockAuth.signInWithPassword.mockRejectedValue(new Error('keystore'));
    expect(await signIn()).toEqual({ error: 'Sign in failed. Please try again.' });
  });
});

describe('signOut', () => {
  it.each([
    ['succeeds', () => mockAuth.signOut.mockResolvedValue({ error: null })],
    ['returns an error', () => mockAuth.signOut.mockResolvedValue({ error: new Error('offline') })],
    ['throws', () => mockAuth.signOut.mockRejectedValue(new Error('offline'))],
  ])('signs this device out when the server call %s', async (_name, arrange) => {
    arrange();
    store.set('doraemon-auth', JSON.stringify(session));
    const { result } = await setup();
    await waitFor(() => expect(result.current.status).toBe('signedIn'));
    client.setQueryData(['tasks'], [1]);

    await act(() => result.current.signOut());

    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(result.current.status).toBe('signedOut');
    expect(store.size).toBe(0);
    expect(client.getQueryData(['tasks'])).toBeUndefined();
  });
});

it('refreshes tokens only while the app is in the foreground', async () => {
  let change!: (state: AppStateStatus) => void;
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    change = handler as (state: AppStateStatus) => void;
    return { remove: jest.fn() } as never;
  });
  await setup();

  await act(async () => change('background'));
  expect(mockAuth.stopAutoRefresh).toHaveBeenCalledTimes(1);
  await act(async () => change('active'));
  expect(mockAuth.startAutoRefresh).toHaveBeenCalledTimes(1);
  spy.mockRestore();
});
