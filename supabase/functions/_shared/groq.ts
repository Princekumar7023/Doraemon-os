// Groq chat completions in JSON mode, with model fallback.
// Errors thrown here carry fixed messages only: never the API key, the prompt or Groq's reply.

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

/** Tried in order. If a model leaves Groq's free tier, change it here only. */
export const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'] as const;

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

/** Per-model request timeout. Two models stay well inside the Edge Function wall-clock limit. */
const TIMEOUT_MS = 25_000;

export class AiUnavailable extends Error {
  constructor() {
    super('AI provider unavailable');
    this.name = 'AiUnavailable';
  }
}

export class BadJson extends Error {
  constructor() {
    super('AI provider returned invalid JSON');
    this.name = 'BadJson';
  }
}

type Outcome = { ok: true; value: unknown } | { ok: false; kind: 'retry' | 'stop' | 'bad_json' };

type GroqDeps = { apiKey: string; fetch: typeof fetch; temperature?: number };

async function tryModel(
  model: string,
  messages: ChatMessage[],
  deps: GroqDeps,
): Promise<Outcome> {
  let res: Response;
  try {
    res = await deps.fetch(GROQ_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${deps.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        response_format: { type: 'json_object' },
        temperature: deps.temperature ?? 0.3,
        max_completion_tokens: 4096,
        reasoning_effort: 'low',
        include_reasoning: false,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { ok: false, kind: 'retry' }; // network error or timeout
  }

  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    // A rejected key or forbidden account fails the same way for every model.
    if (res.status === 401 || res.status === 403) return { ok: false, kind: 'stop' };
    // 429 and 5xx: next model. 400/422 can be JSON-mode generation failures, which another
    // model may not repeat; a genuinely bad request fails on every model, which is harmless.
    return { ok: false, kind: 'retry' };
  }

  try {
    const body = await res.json();
    const content = body?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') return { ok: false, kind: 'bad_json' };
    return { ok: true, value: JSON.parse(content) };
  } catch {
    return { ok: false, kind: 'bad_json' };
  }
}

export async function groqJson(messages: ChatMessage[], deps: GroqDeps): Promise<unknown> {
  if (!deps.apiKey) throw new AiUnavailable();

  let lastWasBadJson = false;
  for (const model of GROQ_MODELS) {
    const out = await tryModel(model, messages, deps);
    if (out.ok) return out.value;
    if (out.kind === 'stop') throw new AiUnavailable();
    lastWasBadJson = out.kind === 'bad_json';
  }
  throw lastWasBadJson ? new BadJson() : new AiUnavailable();
}
