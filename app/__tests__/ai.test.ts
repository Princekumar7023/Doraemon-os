import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';

import {
  AiAuthError,
  AiBadResponseError,
  AiError,
  AiOfflineError,
  AiQuotaError,
  AiUnavailableError,
  callAi,
} from '@/lib/ai';

const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => ({
  get supabase() {
    return { functions: { invoke: mockInvoke } };
  },
}));

const identity = (raw: unknown) => raw;
const httpError = (status: number) =>
  ({ data: null, error: new FunctionsHttpError(new Response('{}', { status })) });

beforeEach(() => mockInvoke.mockReset());

it('calls the ai function with { task, input } and returns the validated value', async () => {
  mockInvoke.mockResolvedValue({ data: { data: { entries: [1] } }, error: null });
  const validate = jest.fn((raw: unknown) => (raw as { entries: number[] }).entries.length);
  await expect(callAi('parse_expenses', { text: 'chai 20' }, validate)).resolves.toBe(1);
  expect(mockInvoke).toHaveBeenCalledTimes(1);
  const [name, opts] = mockInvoke.mock.calls[0];
  expect(name).toBe('ai');
  expect(opts.body).toEqual({ task: 'parse_expenses', input: { text: 'chai 20' } });
  expect(opts.timeout).toBeGreaterThan(0);
  expect(validate).toHaveBeenCalledWith({ entries: [1] });
});

it.each([
  [401, AiAuthError],
  [429, AiQuotaError],
  [503, AiUnavailableError],
  [500, AiUnavailableError],
  [400, AiUnavailableError],
])('maps HTTP %i to %p', async (status, Err) => {
  mockInvoke.mockResolvedValue(httpError(status));
  const err = await callAi('briefing', {}, identity).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(Err);
  expect(err).toBeInstanceOf(AiError);
});

it('maps a network failure to AiOfflineError', async () => {
  mockInvoke.mockResolvedValue({ data: null, error: new FunctionsFetchError(new TypeError('Network request failed')) });
  await expect(callAi('briefing', {}, identity)).rejects.toBeInstanceOf(AiOfflineError);
});

it('maps invoke throwing to AiOfflineError', async () => {
  mockInvoke.mockRejectedValue(new TypeError('Network request failed'));
  await expect(callAi('briefing', {}, identity)).rejects.toBeInstanceOf(AiOfflineError);
});

it('maps a relay error to AiUnavailableError', async () => {
  mockInvoke.mockResolvedValue({ data: null, error: new FunctionsRelayError(new Response('', { status: 502 })) });
  await expect(callAi('briefing', {}, identity)).rejects.toBeInstanceOf(AiUnavailableError);
});

it('a validate that throws gives AiBadResponseError', async () => {
  mockInvoke.mockResolvedValue({ data: { data: { nope: true } }, error: null });
  const validate = () => {
    throw new Error('invalid shape');
  };
  await expect(callAi('estimate_meal', { text: 'dal' }, validate)).rejects.toBeInstanceOf(AiBadResponseError);
});

it.each([
  ['null', null],
  ['a string', 'hello'],
  ['an object without data', { other: 1 }],
])('a response body that is %s gives AiBadResponseError and skips validate', async (_c, body) => {
  mockInvoke.mockResolvedValue({ data: body, error: null });
  const validate = jest.fn(identity);
  await expect(callAi('briefing', {}, validate)).rejects.toBeInstanceOf(AiBadResponseError);
  expect(validate).not.toHaveBeenCalled();
});

it('errors carry a short user-facing message and no upstream detail', async () => {
  mockInvoke.mockResolvedValue({ data: null, error: new FunctionsFetchError(new Error('secret-ish detail')) });
  const err = (await callAi('briefing', {}, identity).catch((e: unknown) => e)) as Error;
  expect(err.message.length).toBeGreaterThan(0);
  expect(err.message).not.toContain('secret-ish');
  expect(err.name).toBe('AiOfflineError');
});
