/** Telling a real network failure from a server that answered "no". */
import { MutationObserver, onlineManager, QueryObserver } from '@tanstack/react-query';
import { createClient } from '@supabase/supabase-js';

import { failureKind, failureText } from '@/lib/errors';
import { queryClient } from '@/lib/queryClient';

/** What the app's own `if (error) throw error` would throw, from the real client library. */
async function insertError(fetch: () => Promise<Response>) {
  const client = createClient('http://test.invalid', 'anon-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch },
  });
  const { error } = await client.from('tasks').insert({ title: 'x' });
  return error;
}

const answer = (status: number, body: string) => async () =>
  new Response(body, { status, headers: { 'Content-Type': 'application/json' } });

const refused = (status: number, code: string) =>
  answer(status, JSON.stringify({ code, message: 'refused', details: null, hint: null }));

describe('failureKind, on errors made by supabase-js itself', () => {
  it.each([
    ['fetch cannot connect', new TypeError('Network request failed')],
    ['the request is aborted', Object.assign(new Error('Aborted'), { name: 'AbortError' })],
  ])('is network when %s', async (_name, thrown) => {
    const error = await insertError(async () => {
      throw thrown;
    });
    expect(failureKind(error)).toBe('network');
  });

  it.each([
    ['a missing grant', refused(403, '42501')],
    ['a failed check', refused(400, '23514')],
    ['a missing column', refused(400, 'PGRST204')],
    ['a gateway page', answer(502, '<html>Bad gateway</html>')],
  ])('is server for %s', async (_name, fetch) => {
    expect(failureKind(await insertError(fetch))).toBe('server');
  });

  it.each(['PGRST301', 'PGRST303'])('is session for %s', async (code) => {
    expect(failureKind(await insertError(refused(401, code)))).toBe('session');
  });

  it('is server for errors the app raises itself, and for nothing at all', () => {
    expect(failureKind(new Error('Note not saved: empty'))).toBe('server');
    expect(failureKind(null)).toBe('server');
  });
});

describe('failureText', () => {
  const text = (error: unknown) => failureText(error, 'Save nahi hua.', 'Internet check karo.');

  it('mentions the internet only for a network failure', () => {
    expect(text({ code: '', message: 'TypeError: Network request failed' })).toBe(
      'Internet check karo.',
    );
    expect(text({ code: '42501', message: 'permission denied' })).toBe(
      'Save nahi hua. Server ne mana kar diya (code 42501). Thodi der baad try karo.',
    );
    expect(text({ code: 'PGRST303', message: 'JWT expired' })).toBe(
      'Save nahi hua. Login expire ho gaya. Sign out karke dobara sign in karo.',
    );
    expect(text({ message: 'no rows' })).toBe(
      'Save nahi hua. Server ne mana kar diya. Thodi der baad try karo.',
    );
  });
});

describe('the app query client', () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    queryClient.clear();
    warn.mockRestore();
  });

  it('sends a save even when the phone is thought to be offline', async () => {
    onlineManager.setOnline(false);
    const mutationFn = jest.fn(async () => 'saved');
    const saving = new MutationObserver(queryClient, { mutationFn, gcTime: Infinity }).mutate();
    await tick();

    expect(mutationFn).toHaveBeenCalledTimes(1);
    onlineManager.setOnline(true);
    await saving;
  });

  const failSave = (error: unknown) =>
    new MutationObserver(queryClient, {
      mutationKey: ['tasks'],
      mutationFn: () => Promise.reject(error),
      gcTime: Infinity,
    })
      .mutate()
      .catch(() => {});

  it('warns with the code and message of a failed save, and nothing else', async () => {
    await failSave({
      code: '42501',
      message: 'permission denied for table tasks',
      details: 'Failing row contains (my private title)',
      hint: 'eyJhbGciOi.payload.signature',
    });

    expect(warn.mock.calls).toEqual([
      ['[doraemon] save failed (tasks): 42501 permission denied for table tasks'],
    ]);
  });

  it('keeps a value or a token quoted in the message out of the terminal', async () => {
    await failSave({ code: '22P02', message: 'invalid input syntax: "my private title"' });
    await failSave({ message: 'bad token eyJhbGciOi.eyJzdWIiOi.c2ln' });

    const logged = warn.mock.calls.flat().join('\n');
    expect(logged).toContain('22P02');
    expect(logged).not.toContain('my private title');
    expect(logged).not.toContain('eyJ');
  });

  it('warns when a list cannot load', async () => {
    const observer = new QueryObserver(queryClient, {
      queryKey: ['notes'],
      queryFn: () => Promise.reject({ code: '42501', message: 'permission denied for table notes' }),
      retry: false,
    });
    const unsubscribe = observer.subscribe(() => {});
    await tick();
    unsubscribe();

    expect(warn.mock.calls).toEqual([
      ['[doraemon] load failed (notes): 42501 permission denied for table notes'],
    ]);
  });
});
