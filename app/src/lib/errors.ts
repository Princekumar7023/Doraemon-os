/** Why a request failed, so that only a real network failure is ever called one. */
export type FailureKind = 'network' | 'session' | 'server';

type Failure = { code?: unknown; message?: unknown };

// PostgREST's answers for a login it will not accept.
const SESSION_CODES = ['PGRST301', 'PGRST302', 'PGRST303'];

export function failureKind(error: unknown): FailureKind {
  const { code, message } = (error ?? {}) as Failure;
  // A request that got no answer: postgrest-js sets an empty code and "<Name>Error: <why>".
  // Anything the server answered carries a code, or no `code` property at all.
  if (code === '' && /^\w*Error: /.test(String(message))) return 'network';
  if (SESSION_CODES.includes(code as string)) return 'session';
  return 'server';
}

/**
 * The banner for a write that failed. `offline` is the whole sentence for a network failure;
 * every other failure starts with `failed` and says what actually happened.
 */
export function failureText(error: unknown, failed: string, offline: string): string {
  const kind = failureKind(error);
  if (kind === 'network') return offline;
  if (kind === 'session') {
    return `${failed} Login expire ho gaya. Sign out karke dobara sign in karo.`;
  }
  const { code } = (error ?? {}) as Failure;
  const detail = code ? ` (code ${String(code)})` : '';
  return `${failed} Server ne mana kar diya${detail}. Thodi der baad try karo.`;
}
