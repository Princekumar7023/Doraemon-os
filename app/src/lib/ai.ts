import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from './supabase';

/** Must match AI_TASKS in supabase/functions/ai/prompts.ts. */
export type AiTask =
  | 'parse_expenses'
  | 'estimate_meal'
  | 'assistant'
  | 'briefing'
  | 'learning_card'
  | 'saving_tips'
  | 'mail_digest'
  | 'web_search'
  | 'suggest'
  | 'news_digest';

/** Base class; screens can show `error.message` as-is (short, user-facing, no technical detail). */
export class AiError extends Error {}

export class AiQuotaError extends AiError {
  name = 'AiQuotaError';
  constructor() {
    super('Aaj ki AI limit khatam ho gayi. Kal phir try karo.');
  }
}
export class AiUnavailableError extends AiError {
  name = 'AiUnavailableError';
  constructor() {
    super('AI abhi available nahi hai. Thodi der baad try karo.');
  }
}
export class AiAuthError extends AiError {
  name = 'AiAuthError';
  constructor() {
    super('Session expire ho gaya. Please sign in again.');
  }
}
export class AiOfflineError extends AiError {
  name = 'AiOfflineError';
  constructor() {
    super('Internet nahi hai. Connection check karke try karo.');
  }
}
export class AiBadResponseError extends AiError {
  name = 'AiBadResponseError';
  constructor() {
    super('AI ka jawab samajh nahi aaya. Phir se try karo.');
  }
}

const TIMEOUT_MS = 60_000;

function errorFor(error: unknown): AiError {
  if (error instanceof FunctionsFetchError) return new AiOfflineError();
  if (error instanceof FunctionsHttpError) {
    const status = (error.context as { status?: number } | undefined)?.status;
    if (status === 401) return new AiAuthError();
    if (status === 429) return new AiQuotaError();
  }
  return new AiUnavailableError();
}

/**
 * Calls the `ai` Edge Function and returns `validate(data)`. The AI's answer is untrusted:
 * `validate` must check its shape and throw (or return a safe value) on anything unexpected.
 * Never saves anything; callers save only after the user confirms.
 */
export async function callAi<T>(task: AiTask, input: unknown, validate: (raw: unknown) => T): Promise<T> {
  let result: { data: unknown; error: unknown };
  try {
    result = await supabase.functions.invoke('ai', { body: { task, input }, timeout: TIMEOUT_MS });
  } catch {
    throw new AiOfflineError();
  }
  if (result.error) throw errorFor(result.error);

  const body = result.data;
  if (!body || typeof body !== 'object' || !('data' in body)) throw new AiBadResponseError();
  try {
    return validate((body as { data: unknown }).data);
  } catch {
    throw new AiBadResponseError();
  }
}
