import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

/**
 * Development only: shows the real reason for a failure in the Metro terminal. Only the code and
 * the message are printed, never `details` or `hint`, which can hold row data.
 */
function warnFailure(action: 'save' | 'load', key: unknown, error: unknown) {
  if (!__DEV__) return;
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  // Postgres class 22 (bad value) messages quote the value that was sent.
  const text = code?.startsWith('22')
    ? '(message hidden: it can quote what was typed)'
    : String(message).slice(0, 200).replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[token]');
  console.warn(`[doraemon] ${action} failed (${String(key)}): ${code || 'no code'} ${text}`);
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => warnFailure('load', query.queryKey[0], error),
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) =>
      warnFailure('save', mutation.options.mutationKey?.[0], error),
  }),
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
    // Always send a save and judge the real failure, never a guess about connectivity.
    mutations: { networkMode: 'always' },
  },
});
