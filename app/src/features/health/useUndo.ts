import { useEffect, useState } from 'react';

/** How long a deleted entry can be brought back. */
const UNDO_MS = 5000;

/** The id of the entry just deleted, forgotten after a while. */
export function useUndo() {
  const [deleted, setDeleted] = useState<string | null>(null);
  useEffect(() => {
    if (deleted === null) return;
    const timer = setTimeout(() => setDeleted(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [deleted]);
  return [deleted, setDeleted] as const;
}
