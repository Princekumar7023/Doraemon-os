/** Accounts kept by hand: balance = opening + income - expenses. Added in paise. */
import type { Transaction } from '@/features/money/logic';
import { MAX_AMOUNT } from '@/features/money/validators';

export const ACCOUNT_KINDS = ['cash', 'bank', 'upi', 'wallet', 'other'] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];
export const KIND_LABELS: Record<AccountKind, string> = {
  cash: 'Cash',
  bank: 'Bank',
  upi: 'UPI',
  wallet: 'Wallet',
  other: 'Other',
};
export const NAME_MAX = 40;
/** How far from nothing an opening balance may be. */
export const MAX_OPENING = MAX_AMOUNT * 100;

export type Account = {
  id: string;
  name: string;
  kind: AccountKind;
  opening_balance: number;
  is_default: boolean;
};

/** The account an entry counts under: its own while there is one, else the default. */
export function accountOf(accounts: Account[], id: string | null | undefined): Account | undefined {
  return accounts.find((account) => account.id === id) ?? accounts.find((account) => account.is_default);
}

type Money = Pick<Transaction, 'kind' | 'amount' | 'account_id'>;

export function balances(accounts: Account[], rows: Money[]) {
  const paise = new Map(accounts.map((a) => [a.id, Math.round(a.opening_balance * 100)]));
  for (const row of rows) {
    const account = accountOf(accounts, row.account_id);
    if (!account) continue;
    const amount = Math.round(Number(row.amount) * 100);
    paise.set(account.id, paise.get(account.id)! + (row.kind === 'income' ? amount : -amount));
  }
  return {
    list: accounts.map((account) => ({ account, balance: paise.get(account.id)! / 100 })),
    total: [...paise.values()].reduce((sum, value) => sum + value, 0) / 100,
  };
}

/** A typed opening balance such as "1,200" or "-500"; empty is nothing; null if it is neither. */
export function parseOpening(text: string): number | null {
  const plain = text.replace(/[,\s]/g, '');
  if (plain === '') return 0;
  if (!/^-?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(plain)) return null;
  const value = Math.round(Number(plain) * 100) / 100;
  return Math.abs(value) <= MAX_OPENING ? value + 0 : null;
}
