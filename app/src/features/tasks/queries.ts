import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { TRASH_KEY } from '@/features/trash/key';
import { nextAfterDone } from '@/lib/repeat';
import { supabase } from '@/lib/supabase';
import { todayIST } from '@/lib/dates';
import { useToday } from '@/lib/useToday';

import { filterTasks, type Task, type TaskFilter } from './logic';

/** The last four are sent only when they say something. */
export type NewTask = { title: string; due_at: string | null; priority: Task['priority'] } & Partial<
  Pick<Task, 'notes' | 'repeat_rule' | 'repeat_anchor' | 'remind_style'>
>;
export type TaskEdit = NewTask & { id: string };

const KEY = ['tasks'] as const;
const COLUMNS = 'id, title, notes, due_at, priority, done_at, repeat_rule, repeat_anchor, remind_style';

// One queue for all task writes, so quick taps reach the server in the order they were made.
const WRITE = { mutationKey: KEY, scope: { id: 'tasks' } };

async function fetchTasks(): Promise<Task[]> {
  const { data, error } = await supabase
    .from('tasks')
    .select(COLUMNS)
    .is('deleted_at', null)
    // Open tasks first: if the server ever caps the rows, only old finished ones are cut.
    .order('done_at', { ascending: false, nullsFirst: true })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as Task[];
}

export function useTasks(filter: TaskFilter) {
  const today = useToday();
  return useQuery({
    queryKey: KEY,
    queryFn: fetchTasks,
    select: (tasks) => filterTasks(tasks, filter, today),
  });
}

/** Changes the cached list, if it has been loaded. */
function edit(client: QueryClient, change: (tasks: Task[]) => Task[]) {
  client.setQueryData<Task[]>(KEY, (tasks) => tasks && change(tasks));
}

// Reload from the server after the last pending write; earlier ones would bring back old rows.
function reloadWhenIdle(client: QueryClient) {
  if (client.isMutating({ mutationKey: KEY }) === 1) {
    void client.invalidateQueries({ queryKey: KEY });
  }
}

export function useCreateTask() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async ({ title, ...rest }: NewTask) => {
      const { data, error } = await supabase
        .from('tasks')
        .insert({ title: title.trim(), ...rest })
        .select(COLUMNS)
        .single();
      if (error) throw error;
      return data as Task;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (task) => edit(client, (tasks) => [task, ...tasks]),
    onSettled: () => reloadWhenIdle(client),
  });
}

/** Changes a saved task in place. */
export function useUpdateTask() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async ({ id, title, ...rest }: TaskEdit) => {
      const { data, error } = await supabase
        .from('tasks')
        .update({ title: title.trim(), ...rest })
        .eq('id', id)
        .is('deleted_at', null)
        .select(COLUMNS)
        .single();
      if (error) throw error;
      return data as Task;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (saved) =>
      edit(client, (tasks) => tasks.map((t) => (t.id === saved.id ? saved : t))),
    onSettled: () => reloadWhenIdle(client),
  });
}

type TaskPatch = { done_at: string | null } | { due_at: string } | { deleted_at: string };

async function updateTask(id: string, patch: TaskPatch) {
  // Asking for the row back makes "nothing was updated" an error instead of a silent success.
  const { error } = await supabase.from('tasks').update(patch).eq('id', id).select('id').single();
  if (error) throw error;
}

/**
 * What ticking a task changes. A repeating one is never marked done: it moves to its next date, so
 * it comes back.
 */
export function tickPatch(task: Task, today: string): { done_at: string | null } | { due_at: string } {
  if (!task.done_at && task.due_at) {
    const next = nextAfterDone(task.due_at, task.repeat_anchor ?? null, task.repeat_rule ?? 'none', today);
    if (next) return { due_at: next };
  }
  return { done_at: task.done_at ? null : new Date().toISOString() };
}

/** A change to one task's dates, shown at once and put back if the save fails. */
function useTaskPatch<V>(taskOf: (variables: V) => Task, patchOf: (variables: V) => TaskPatch) {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: (variables: V) => updateTask(taskOf(variables).id, patchOf(variables)),
    onMutate: async (variables: V) => {
      await client.cancelQueries({ queryKey: KEY });
      const { id } = taskOf(variables);
      const patch = patchOf(variables);
      edit(client, (tasks) => tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },
    onError: (_error, variables) => {
      const task = taskOf(variables);
      edit(client, (tasks) => tasks.map((t) => (t.id === task.id ? task : t)));
    },
    onSettled: () => reloadWhenIdle(client),
  });
}

export function useToggleTask() {
  return useTaskPatch(
    (task: Task) => task,
    (task) => tickPatch(task, todayIST()),
  );
}

/** Puts a repeating task back on the date it had: the "undo" of ticking it. */
export function usePutBackTask() {
  return useTaskPatch(
    (task: Task) => task,
    (task) => ({ due_at: task.due_at! }),
  );
}

/** Soft delete: the row stays in the database, and in Recently Deleted, with `deleted_at` set. */
export function useDeleteTask() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: (task: Task) => updateTask(task.id, { deleted_at: new Date().toISOString() }),
    onMutate: async (task) => {
      await client.cancelQueries({ queryKey: KEY });
      edit(client, (tasks) => tasks.filter((t) => t.id !== task.id));
    },
    onError: (_error, task) =>
      edit(client, (tasks) => [...tasks.filter((t) => t.id !== task.id), task]),
    onSettled: () => {
      reloadWhenIdle(client);
      void client.invalidateQueries({ queryKey: [TRASH_KEY] });
    },
  });
}
