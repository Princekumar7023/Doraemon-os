/**
 * Regression: "Goal banao" crashed on the phone with "Cannot read property 'id' of null". The React
 * Compiler, which Jest did not run, had moved a `goal.id` read into rendering. Only the network is
 * faked here: the screens, hooks, Supabase client and `uuid` are the real ones.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';

import { GoalForm } from '@/features/budgets/GoalForm';

import MoneyTab from '../app/(tabs)/money';

const mockRequests: { method: string; table: string; body: unknown }[] = [];
jest.mock('@/lib/supabase', () => {
  const { createClient } = jest.requireActual('@supabase/supabase-js');
  return {
    supabase: createClient('http://supabase.test', 'anon', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        // Every table is empty, so the goal is null; writes are accepted.
        fetch: async (url: string, init: { method?: string; body?: string } = {}) => {
          const method = init.method ?? 'GET';
          const table = new URL(url).pathname.split('/').pop()!;
          mockRequests.push({ method, table, body: init.body ? JSON.parse(init.body) : null });
          return new Response(method === 'GET' ? '[]' : null, {
            status: method === 'GET' ? 200 : 201,
            headers: { 'content-type': 'application/json' },
          });
        },
      },
    }),
  };
});
jest.mock('@expo/ui/community/datetime-picker', () => ({ __esModule: true, default: () => null }));

jest.setTimeout(30_000);

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const loaded = () => waitFor(() => expect(screen.queryAllByTestId(/-loading$/)).toEqual([]));

it('is tested as the phone runs it: app code goes through the React Compiler', () => {
  // Fails if jest.transformer.js is dropped, which would let the crash back in unseen.
  expect(String(GoalForm)).toMatch(/\$\[\d+\]/);
});

it('opens the new goal form when there is no goal, and saves it', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await renderRouter(
    { index: MoneyTab },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await loaded();
  await press('open-budgets');
  await loaded();

  await press('goal-new');
  expect(screen.getByRole('header', { name: 'Naya goal' })).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByTestId('goal-name'), 'Phone');
  await fireEvent.changeText(screen.getByTestId('goal-target'), '500');
  await press('goal-save');

  await waitFor(() => expect(screen.queryByTestId('goal-name')).toBeNull());
  const written = mockRequests.find(({ method }) => method === 'POST')!;
  expect(written.table).toBe('savings_goals');
  expect(written.body).toMatchObject({ name: 'Phone', target: 500, saved: 0, target_date: null });
  expect((written.body as { id: string }).id).toMatch(/^[0-9a-f-]{36}$/);
  await act(async () => client.clear());
});
