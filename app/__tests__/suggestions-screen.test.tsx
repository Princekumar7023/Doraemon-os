/** The Suggestions screen and card: Task banao saves only on Confirm, the bin dismisses, clashes show. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { CalendarEvent } from '@/features/suggestions/logic';
import { SuggestionsScreen } from '@/features/suggestions/SuggestionsScreen';
import { keepSharedText } from '@/features/suggestions/sharedText';

import { createFakeSuggestionsTable } from '../test-utils/fake-suggestions-table';
import { glows } from '../test-utils/glows';

jest.setTimeout(30_000);

const mockDb = createFakeSuggestionsTable();
jest.mock('@/lib/supabase', () => ({ supabase: { from: (name: string) => mockDb.from(name) } }));

const card = (over: Record<string, unknown> = {}) => ({
  id: 's1',
  source_kind: 'mail',
  source_ref: 'm1',
  title: 'Semester fees bharo',
  why: 'Kal 5 baje tak fees bharni hai',
  noticed_at: '2026-12-14T04:00:00Z',
  steps: ['Portal kholo', 'UPI se pay karo'],
  facts: [{ text: 'Late fee 500 rupees', source: 'Mail: College office' }],
  resource: { label: 'College office', url: 'https://mail.google.com/mail/u/0/#all/m1' },
  starts_on: '2026-12-15',
  ends_on: null,
  status: 'new',
  deleted_at: null,
  ...over,
});

let client: QueryClient;

async function show(events: CalendarEvent[] | null = null) {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <QueryClientProvider client={client}>
        <SuggestionsScreen events={events} />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  mockDb.reset();
  jest.useFakeTimers({ now: new Date('2026-12-14T06:00:00Z') });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

it('shows the mascot when there is nothing to do', async () => {
  await show();
  await waitFor(() => expect(screen.getByText('Abhi kuch karna baaki nahi')).toBeOnTheScreen());
});

it('shows the mascot and a retry when the list cannot load', async () => {
  mockDb.failNext(new Error('boom'));
  await show();
  await waitFor(() => expect(screen.getByText('Suggestions load nahi hue')).toBeOnTheScreen());
  await fireEvent.press(screen.getByTestId('suggestions-retry'));
  await waitFor(() => expect(screen.getByText('Abhi kuch karna baaki nahi')).toBeOnTheScreen());
});

it('opens a card, and Task banao saves a task only on Confirm, then the card is done', async () => {
  mockDb.rows.suggestions.push(card());
  await show();
  await waitFor(() => expect(screen.getByTestId('suggestion-s1')).toBeOnTheScreen());
  await fireEvent.press(screen.getByTestId('suggestion-s1'));

  expect(screen.getAllByText('Kal 5 baje tak fees bharni hai')).toHaveLength(2);
  expect(screen.getByText('Suggested steps')).toBeOnTheScreen();
  expect(screen.getByText('UPI se pay karo')).toBeOnTheScreen();
  expect(screen.getByText('Decisions and updates')).toBeOnTheScreen();
  expect(screen.getByText('Mail: College office')).toBeOnTheScreen();
  expect(screen.getByText(/Noticed aaj 09:30 · AI ka sujhav/)).toBeOnTheScreen();
  expect(glows()).toHaveLength(1);

  await fireEvent.press(screen.getByTestId('suggestion-task'));
  expect(mockDb.rows.tasks).toHaveLength(0);
  expect(screen.queryByTestId('suggestion-task')).toBeNull();
  expect(glows()).toHaveLength(1);

  await fireEvent.press(screen.getByTestId('proposal-confirm'));
  await waitFor(() => expect(mockDb.rows.tasks).toHaveLength(1));
  expect(mockDb.rows.tasks[0]).toMatchObject({ title: 'Semester fees bharo', due_at: '2026-12-15T03:30:00.000Z', priority: 2 });
  await waitFor(() => expect(mockDb.rows.suggestions[0].status).toBe('done'));
});

it('Cancel in the preview saves nothing and brings Task banao back', async () => {
  mockDb.rows.suggestions.push(card());
  await show();
  await waitFor(() => screen.getByTestId('suggestion-s1'));
  await fireEvent.press(screen.getByTestId('suggestion-s1'));
  await fireEvent.press(screen.getByTestId('suggestion-task'));
  await fireEvent.press(screen.getByTestId('proposal-cancel'));
  expect(screen.getByTestId('suggestion-task')).toBeOnTheScreen();
  expect(mockDb.rows.tasks).toHaveLength(0);
});

it('the bin dismisses the card (soft delete) and closes the sheet', async () => {
  mockDb.rows.suggestions.push(card());
  await show();
  await waitFor(() => screen.getByTestId('suggestion-s1'));
  await fireEvent.press(screen.getByTestId('suggestion-s1'));
  await fireEvent.press(screen.getByTestId('suggestion-dismiss'));
  await waitFor(() => expect(screen.queryByTestId('suggestion-sheet')).toBeNull());
  expect(mockDb.rows.suggestions[0]).toMatchObject({ status: 'dismissed' });
  expect(mockDb.rows.suggestions[0].deleted_at).not.toBeNull();
  await waitFor(() => expect(screen.getByText('Abhi kuch karna baaki nahi')).toBeOnTheScreen());
});

it('lists the calendar events that clash with the deadline', async () => {
  mockDb.rows.suggestions.push(card());
  await show([
    { id: 'e1', title: 'Team sync', start: '2026-12-15T10:00:00+05:30', end: '2026-12-15T11:00:00+05:30' },
    { id: 'e2', title: 'Doctor', start: '2026-12-16T10:00:00+05:30', end: '2026-12-16T11:00:00+05:30' },
  ]);
  await waitFor(() => screen.getByTestId('suggestion-s1'));
  await fireEvent.press(screen.getByTestId('suggestion-s1'));
  expect(screen.getByText('1 event clash karta hai')).toBeOnTheScreen();
  expect(screen.getByText('Kal 10:00 · Team sync')).toBeOnTheScreen();
  expect(screen.queryByText(/Doctor/)).toBeNull();
});

it('opens the mail in Gmail, and shows a shared text kept in memory', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  mockDb.rows.suggestions.push(card());
  mockDb.rows.suggestions.push(card({ id: 's2', source_kind: 'share', source_ref: 'h1', title: 'Shared', noticed_at: '2026-12-14T03:00:00Z', resource: { label: 'Share kiya hua text' } }));
  keepSharedText('h1', 'Kal party hai, 7 baje');
  await show();
  await waitFor(() => screen.getByTestId('suggestion-s1'));
  await fireEvent.press(screen.getByTestId('suggestion-s1'));
  await fireEvent.press(screen.getByTestId('suggestion-resource'));
  expect(open).toHaveBeenCalledWith('https://mail.google.com/mail/u/0/#all/m1');
  await fireEvent.press(screen.getByTestId('suggestion-scrim'));
  await fireEvent.press(screen.getByTestId('suggestion-s2'));
  expect(screen.getByText('Kal party hai, 7 baje')).toBeOnTheScreen();
});
