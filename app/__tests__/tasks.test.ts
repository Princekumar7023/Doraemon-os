/** Task logic and data hooks, against an in-memory table. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { createElement, type PropsWithChildren } from 'react';

import {
  dueAtIST,
  dueParts,
  filterTasks,
  formatDue,
  isDueToday,
  sortTasks,
  type Task,
} from '@/features/tasks/logic';
import { useCreateTask, useDeleteTask, useTasks, useToggleTask } from '@/features/tasks/queries';
import { useToday } from '@/lib/useToday';

import { createFakeTasksTable } from '../test-utils/fake-tasks-table';

const mockTable = createFakeTasksTable();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockTable.from(name) },
}));

const task = (fields: Partial<Task> = {}): Task => ({
  id: 'x',
  title: 'x',
  notes: null,
  due_at: null,
  priority: 2,
  done_at: null,
  ...fields,
});

describe('isDueToday', () => {
  const today = '2026-12-12';

  it('counts 00:30 IST as today although it is still yesterday in UTC', () => {
    expect(isDueToday(task({ due_at: '2026-12-11T19:00:00Z' }), today)).toBe(true);
  });

  it('excludes 23:30 IST of the previous day', () => {
    expect(isDueToday(task({ due_at: '2026-12-11T18:00:00Z' }), today)).toBe(false);
  });

  it('excludes the next IST midnight', () => {
    expect(isDueToday(task({ due_at: '2026-12-12T18:30:00+00:00' }), today)).toBe(false);
  });

  it('is false without a due date', () => {
    expect(isDueToday(task(), today)).toBe(false);
  });
});

describe('sortTasks', () => {
  const doneP1 = task({ id: 'done', priority: 1, done_at: '2026-12-12T01:00:00Z' });
  const openP3 = task({ id: 'p3-no-due', priority: 3 });
  const tomorrow = task({ id: 'p1-tomorrow', priority: 1, due_at: '2026-12-13T04:00:00Z' });
  const todayP1 = task({ id: 'p1-today', priority: 1, due_at: '2026-12-12T04:00:00Z' });
  const ids = (tasks: Task[]) => tasks.map((t) => t.id);

  it('orders open before done, then priority, then due date with no-due last', () => {
    const input = [doneP1, openP3, tomorrow, todayP1];
    expect(ids(sortTasks(input))).toEqual(['p1-today', 'p1-tomorrow', 'p3-no-due', 'done']);
    expect(ids(input)).toEqual(['done', 'p3-no-due', 'p1-tomorrow', 'p1-today']);
  });

  it('puts a task without a due date after dated ones of the same priority', () => {
    const noDue = task({ id: 'no-due', priority: 1 });
    expect(ids(sortTasks([noDue, tomorrow]))).toEqual(['p1-tomorrow', 'no-due']);
  });

  it('compares instants, not strings', () => {
    const early = task({ id: 'early', due_at: '2026-12-12T09:00:00+05:30' });
    const late = task({ id: 'late', due_at: '2026-12-12T05:00:00Z' });
    expect(ids(sortTasks([late, early]))).toEqual(['early', 'late']);
  });
});

describe('filterTasks', () => {
  const today = '2026-12-12';
  const rows = [
    task({ id: 'today-done', due_at: '2026-12-12T04:00:00Z', done_at: '2026-12-12T05:00:00Z' }),
    task({ id: 'today-open', due_at: '2026-12-12T04:00:00Z' }),
    task({ id: 'later', due_at: '2026-12-20T04:00:00Z' }),
    task({ id: 'undated' }),
  ];

  it.each([
    ['today', ['today-open', 'today-done']],
    ['done', ['today-done']],
    ['all', ['today-open', 'later', 'undated', 'today-done']],
  ] as const)('%s', (filter, expected) => {
    expect(filterTasks(rows, filter, today).map((t) => t.id)).toEqual(expected);
  });
});

describe('dueAtIST', () => {
  it('reads the date and time as IST', () => {
    expect(dueAtIST('2026-12-12', '00:30')).toBe('2026-12-11T19:00:00.000Z');
    expect(dueAtIST('2026-12-12', '17:00')).toBe('2026-12-12T11:30:00.000Z');
  });

  it('uses IST midnight when only a date is chosen', () => {
    expect(dueAtIST('2026-12-12', null)).toBe('2026-12-11T18:30:00.000Z');
  });
});

describe('formatDue', () => {
  const today = '2026-12-31';

  it.each([
    ['2026-12-31T11:30:00Z', 'Today, 5:00 PM'],
    ['2026-12-30T18:30:00Z', 'Today'],
    ['2026-12-31T19:00:00Z', 'Tomorrow, 12:30 AM'],
    ['2026-12-05T06:30:00Z', '5 Dec, 12:00 PM'],
    ['2027-03-01T03:35:00Z', '1 Mar 2027, 9:05 AM'],
  ])('shows %s as "%s"', (dueAt, label) => {
    expect(formatDue(dueAt, today)).toBe(label);
  });
});

describe('useToday', () => {
  afterEach(() => jest.useRealTimers());

  it('moves to the next day when IST midnight passes while the app is open', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-12T18:29:30Z') });
    const { result, unmount } = await renderHook(() => useToday());
    expect(result.current).toBe('2026-12-12');

    await act(async () => void (await jest.advanceTimersByTimeAsync(60_000)));

    expect(result.current).toBe('2026-12-13');
    await unmount();
  });
});

describe('task hooks', () => {
  let client: QueryClient;
  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client }, children);

  const setup = async (filter: 'all' | 'today' | 'done' = 'all') => {
    const hooks = await renderHook(
      () => ({
        tasks: useTasks(filter),
        create: useCreateTask(),
        toggle: useToggleTask(),
        remove: useDeleteTask(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(hooks.result.current.tasks.isPending).toBe(false));
    return hooks;
  };
  const titles = (tasks: Task[] | undefined) => tasks?.map((t) => t.title);

  beforeEach(() => {
    mockTable.reset();
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
    });
  });

  afterEach(() => client.clear());

  it('useTasks leaves out soft-deleted rows', async () => {
    mockTable.add({ title: 'keep' });
    mockTable.add({ title: 'gone', deleted_at: '2026-12-01T00:00:00Z' });
    const { result } = await setup();
    expect(titles(result.current.tasks.data)).toEqual(['keep']);
  });

  it('useTasks applies the filter', async () => {
    mockTable.add({ title: 'open' });
    mockTable.add({ title: 'finished', done_at: '2026-12-01T00:00:00Z' });
    const { result } = await setup('done');
    expect(titles(result.current.tasks.data)).toEqual(['finished']);
  });

  it('useTasks reports a failed load as an error', async () => {
    mockTable.error = { message: 'offline' };
    const { result } = await setup();
    expect(result.current.tasks.isError).toBe(true);
  });

  it('useCreateTask saves a trimmed title and leaves user_id to the database', async () => {
    const { result } = await setup();

    await act(async () => {
      await result.current.create.mutateAsync({
        title: '  Pay rent  ',
        due_at: '2026-12-12T11:30:00.000Z',
        priority: 1,
      });
    });

    expect(mockTable.writes()[0]).toMatchObject({
      op: 'insert',
      payload: { title: 'Pay rent', due_at: '2026-12-12T11:30:00.000Z', priority: 1 },
    });
    expect(mockTable.writes()[0].payload).not.toHaveProperty('user_id');
    await waitFor(() => expect(titles(result.current.tasks.data)).toEqual(['Pay rent']));
  });

  it('useToggleTask marks a task done and then not done', async () => {
    mockTable.add({ title: 'water plants' });
    const { result } = await setup();

    await act(async () => {
      await result.current.toggle.mutateAsync(result.current.tasks.data![0]);
    });
    expect(mockTable.rows[0].done_at).not.toBeNull();
    await waitFor(() => expect(result.current.tasks.data![0].done_at).not.toBeNull());

    await act(async () => {
      await result.current.toggle.mutateAsync(result.current.tasks.data![0]);
    });
    expect(mockTable.rows[0].done_at).toBeNull();
  });

  it('useToggleTask puts the task back when saving fails', async () => {
    mockTable.add({ title: 'water plants' });
    const { result } = await setup();
    mockTable.error = { message: 'offline' };

    await act(async () => {
      result.current.toggle.mutate(result.current.tasks.data![0]);
    });

    await waitFor(() => expect(result.current.toggle.isError).toBe(true));
    expect(result.current.tasks.data![0].done_at).toBeNull();
  });

  it('useDeleteTask only sets deleted_at', async () => {
    mockTable.add({ title: 'old task' });
    const { result } = await setup();

    await act(async () => {
      await result.current.remove.mutateAsync(result.current.tasks.data![0]);
    });

    expect(mockTable.rows).toHaveLength(1);
    expect(mockTable.rows[0].deleted_at).not.toBeNull();
    expect(mockTable.writes()).toEqual([
      expect.objectContaining({ op: 'update', filters: [['id', 'task-1']] }),
    ]);
    await waitFor(() => expect(result.current.tasks.data).toEqual([]));
  });

  it('useDeleteTask brings the task back when saving fails', async () => {
    mockTable.add({ title: 'old task' });
    const { result } = await setup();
    mockTable.error = { message: 'offline' };

    await act(async () => {
      result.current.remove.mutate(result.current.tasks.data![0]);
    });

    await waitFor(() => expect(result.current.remove.isError).toBe(true));
    expect(titles(result.current.tasks.data)).toEqual(['old task']);
  });
});

describe('dueParts', () => {
  it('splits a due instant into the India date and time', () => {
    expect(dueParts('2026-12-12T19:00:00.000Z')).toEqual({ day: '2026-12-13', time: '00:30' });
  });

  it('has no time for a date stored as India midnight, and nothing without a date', () => {
    expect(dueParts('2026-12-12T18:30:00.000Z')).toEqual({ day: '2026-12-13', time: null });
    expect(dueParts(null)).toEqual({ day: null, time: null });
  });
});
