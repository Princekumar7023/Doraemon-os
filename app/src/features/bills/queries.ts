import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import type { Bill } from './logic';

const KEY = ['bills'] as const;
const COLUMNS = 'id, name, amount, due_on, first_due_on, repeat_rule, remind_days, remind_style, category';
const WRITE = { mutationKey: KEY, scope: { id: 'bills' } };

/** Bills still to be paid: not removed, and not paid for the last time. */
async function fetchBills(): Promise<Bill[]> {
  const { data, error } = await supabase
    .from('bills')
    .select(COLUMNS)
    .is('deleted_at', null)
    .is('archived_at', null)
    .order('due_on', { ascending: true });
  if (error) throw error;
  return (data as Bill[]).map((row) => ({
    ...row,
    amount: row.amount === null ? null : Number(row.amount),
  }));
}

export const useBills = () => useQuery({ queryKey: KEY, queryFn: fetchBills });

/** Adds or changes one. The id is chosen on the phone, so a retry cannot add two. */
export function useSaveBill() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async (bill: Bill) => {
      const { error } = await supabase.from('bills').upsert(bill, { onConflict: 'id' });
      if (error) throw error;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (_data, saved) =>
      client.setQueryData<Bill[]>(KEY, (rows) => rows && [...rows.filter((row) => row.id !== saved.id), saved]),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

/** Soft delete. */
export function useRemoveBill() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('bills')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
        .select('id')
        .single();
      if (error) throw error;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (_data, id) => client.setQueryData<Bill[]>(KEY, (rows) => rows?.filter((row) => row.id !== id)),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

export type Payment = {
  billId: string;
  /** The date being paid, and the one after it (null for a bill that does not repeat). */
  dueOn: string;
  nextDueOn: string | null;
  /** Chosen on the phone before the first try, so a retry cannot pay twice. */
  transactionId: string;
  amount: number;
  category: string;
  note: string;
  accountId: string | null;
  paidOn: string;
};

/** The expense and the bill's next date, saved together by the database (`pay_bill`). */
export function usePayBill() {
  const client = useQueryClient();
  return useMutation({
    ...WRITE,
    mutationFn: async (payment: Payment) => {
      const { error } = await supabase.rpc('pay_bill', {
        p_bill_id: payment.billId,
        p_due_on: payment.dueOn,
        p_next_due_on: payment.nextDueOn,
        p_transaction_id: payment.transactionId,
        p_amount: payment.amount,
        p_category: payment.category,
        p_note: payment.note,
        p_account_id: payment.accountId,
        p_occurred_on: payment.paidOn,
      });
      if (error) throw error;
    },
    onMutate: () => client.cancelQueries({ queryKey: KEY }),
    onSuccess: (_data, { billId, nextDueOn }) =>
      client.setQueryData<Bill[]>(KEY, (rows) =>
        nextDueOn === null
          ? rows?.filter((row) => row.id !== billId)
          : rows?.map((row) => (row.id === billId ? { ...row, due_on: nextDueOn } : row)),
      ),
    // A refusal means the list was out of date, so it is read again either way.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: KEY });
      void client.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}
