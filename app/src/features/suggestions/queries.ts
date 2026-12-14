import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { uuid } from 'expo';

import { callAi } from '@/lib/ai';
import { supabase } from '@/lib/supabase';

import {
  parseSuggestion,
  validateCards,
  type Resource,
  type SourceKind,
  type Suggestion,
  type SuggestionStatus,
} from './validators';

export const SUGGESTIONS_KEY = ['suggestions'] as const;
const COLUMNS =
  'id, source_kind, source_ref, title, why, noticed_at, steps, facts, resource, starts_on, ends_on, status';
/** The newest open cards shown; older ones wait until these are dealt with. */
const SHOWN = 100;

async function fetchSuggestions(): Promise<Suggestion[]> {
  const { data, error } = await supabase
    .from('suggestions')
    .select(COLUMNS)
    .is('deleted_at', null)
    .eq('status', 'new')
    .order('noticed_at', { ascending: false })
    .limit(SHOWN);
  if (error) throw error;
  return (data ?? []).flatMap((row) => parseSuggestion(row) ?? []);
}

/** Open suggestions, newest first. */
export const useSuggestions = () => useQuery({ queryKey: SUGGESTIONS_KEY, queryFn: fetchSuggestions });

/** The refs of one source that already have a card, done, dismissed or not: never sent again. */
export async function knownRefs(kind: SourceKind, refs: string[]): Promise<Set<string>> {
  if (refs.length === 0) return new Set();
  const { data, error } = await supabase
    .from('suggestions')
    .select('source_ref')
    .eq('source_kind', kind)
    .in('source_ref', refs);
  if (error) throw error;
  return new Set((data ?? []).map((row: { source_ref: string }) => row.source_ref));
}

/** One thing a card may be made from. Only the first six fields are sent to the AI. */
export type SourceItem = {
  ref: string;
  source: SourceKind;
  subject: string;
  sender: string;
  snippet: string;
  received: string;
  /** Kept on the phone: where the card points. */
  resource: Resource;
};

/**
 * Asks the AI which items need doing and keeps a card for each. A card that already exists for the
 * same item is left as it is. Returns the new cards ([] when there is nothing to do).
 */
export async function makeSuggestions(items: SourceItem[], today: string): Promise<Suggestion[]> {
  if (items.length === 0) return [];
  const byRef = new Map(items.map((item) => [item.ref, item]));
  const cards = await callAi(
    'suggest',
    {
      today,
      items: items.map(({ ref, source, subject, sender, snippet, received }) => ({
        ref,
        source,
        subject,
        sender,
        snippet,
        received,
      })),
    },
    (raw) => validateCards(raw, new Set(byRef.keys())),
  );
  const noticed = new Date().toISOString();
  const rows: Suggestion[] = cards.flatMap(({ ref, ...card }) => {
    const item = byRef.get(ref);
    if (!item) return [];
    return [{ ...card, id: uuid.v4(), source_kind: item.source, source_ref: ref, noticed_at: noticed, resource: item.resource, status: 'new' as const }];
  });
  if (rows.length === 0) return [];
  const { error } = await supabase
    .from('suggestions')
    .upsert(rows, { onConflict: 'user_id,source_kind,source_ref', ignoreDuplicates: true });
  if (error) throw error;
  return rows;
}

/** The stored card for one source item, if there is one (deleted ones too: they still dedupe). */
export async function findSuggestion(kind: SourceKind, ref: string): Promise<Suggestion | null> {
  const { data, error } = await supabase
    .from('suggestions')
    .select(`${COLUMNS}, deleted_at`)
    .eq('source_kind', kind)
    .eq('source_ref', ref)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = parseSuggestion(data);
  return row && (data as { deleted_at?: unknown }).deleted_at ? { ...row, status: 'dismissed' } : row;
}

/** Keeps one card made on the phone; one already there for the same item is left as it is. */
export async function saveSuggestion(row: Suggestion): Promise<void> {
  const { error } = await supabase
    .from('suggestions')
    .upsert(row, { onConflict: 'user_id,source_kind,source_ref', ignoreDuplicates: true });
  if (error) throw error;
}

/** Done (a task was saved from it) or dismissed (the bin: also soft deleted). */
export function useSetSuggestionStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: SUGGESTIONS_KEY,
    mutationFn: async ({ id, status }: { id: string; status: Exclude<SuggestionStatus, 'new'> }) => {
      const change =
        status === 'dismissed' ? { status, deleted_at: new Date().toISOString() } : { status };
      const { error } = await supabase.from('suggestions').update(change).eq('id', id).select('id').single();
      if (error) throw error;
    },
    onMutate: () => client.cancelQueries({ queryKey: SUGGESTIONS_KEY }),
    onSuccess: (_data, { id }) =>
      client.setQueryData<Suggestion[]>(SUGGESTIONS_KEY, (rows) => rows?.filter((row) => row.id !== id)),
    onSettled: () => client.invalidateQueries({ queryKey: SUGGESTIONS_KEY }),
  });
}
