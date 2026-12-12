import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { useToday } from '@/lib/useToday';

import { filterTasks, type Task, type TaskFilter } from './logic';

export type NewTask = { title: string; due_at: string | null; priority: Task['priority'] };
export type TaskEdit = NewTask & { id: string };

const KEY = ['tasks'] as const;
const COLUMNS = 'id, title, notes, due_at, priority, done_at';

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
    mutationFn: async ({ title, due_at, priority }: NewTask) => {
      const { data, error } = await supabase
        .from('tasks')
        .insert({ title: title.trim(), due_at, priority })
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
    mutationFn: async ({ id, title, due_at, priority }: TaskEdit) => {
      const { data, error } = await supabase
        .from('tasks')
        .update({ title: title.trim(), due_at, priority })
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

async function updateTask(id: string, patch: { done_at: string | null } | { deleted_at: string }) {
  // Asking for the row back makes "nothing was updated" an error instead of a silent success.
  const { error } = await supabase.from('tasks').update(patch).eq('id', id).select('id').single();
  if (error) throw error;
}

export function useToggleTask() {
  const client = useQueryClient();
  const next = (task: Task) => (task.done_at ? null : new Date().toISOString());
  return useMutation({
    ...WRITE,
    mutationFn: (task: Task) => updateTask(task.id, { done_at: next(task) }),
    onMutate: async (task) => {
      await client.cancelQueries({ queryKey: KEY });
      const done_at = next(task);
      edit(client, (tasks) => tasks.map((t) => (t.id === task.id ? { ...t, done_at } : t)));
    },
    onError: (_error, task) =>
      edit(client, (tasks) => tasks.map((t) => (t.id === task.id ? task : t))),
    onSettled: () => reloadWhenIdle(client),
  });
}

/** Soft delete: the row stays in the database with `deleted_at` set. */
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
    onSettled: () => reloadWhenIdle(client),
  });
}
