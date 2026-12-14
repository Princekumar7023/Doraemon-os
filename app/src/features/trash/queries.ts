import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { TRASH_KEY } from './key';

export type TrashKind = 'note' | 'task';

export type Trashed = {
  id: string;
  kind: TrashKind;
  title: string;
  /** A note's text; empty for a task. */
  body: string;
  locked: boolean;
  deleted_at: string;
};

const TABLES = { note: 'notes', task: 'tasks' } as const;
const COLUMNS = { note: 'id, title, body, locked, deleted_at', task: 'id, title, deleted_at' } as const;

async function fetchDeleted(kind: TrashKind): Promise<Trashed[]> {
  const { data, error } = await supabase
    .from(TABLES[kind])
    .select(COLUMNS[kind])
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data as unknown as Partial<Trashed>[]).map(
    (row) => ({ body: '', locked: false, ...row, kind }) as Trashed,
  );
}

export function useDeleted(kind: TrashKind) {
  // Asked again each time the screen opens: a delete elsewhere must show.
  return useQuery({ queryKey: [TRASH_KEY, kind], queryFn: () => fetchDeleted(kind), staleTime: 0 });
}

/** How many are in Recently Deleted; 0 while that is not known. */
export function useDeletedCount(): number {
  const notes = useDeleted('note');
  const tasks = useDeleted('task');
  return (notes.data?.length ?? 0) + (tasks.data?.length ?? 0);
}

function useTrashWrite(write: (item: Trashed) => PromiseLike<{ error: unknown }>) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: [TRASH_KEY],
    scope: { id: TRASH_KEY },
    mutationFn: async (item: Trashed) => {
      const { error } = await write(item);
      if (error) throw error;
    },
    onSettled: (_data, _error, item) =>
      Promise.all([
        client.invalidateQueries({ queryKey: [TRASH_KEY] }),
        client.invalidateQueries({ queryKey: [TABLES[item.kind]] }),
      ]),
  });
}

export function useRestore() {
  return useTrashWrite((item) =>
    supabase.from(TABLES[item.kind]).update({ deleted_at: null }).eq('id', item.id).select('id').single(),
  );
}

/** The database removes only what is already deleted, and only the user's own. */
export function useDeleteForever() {
  return useTrashWrite((item) => supabase.rpc('delete_forever', { p_kind: item.kind, p_id: item.id }));
}
