# V1 spike notes

Running notes for things the plan asks the builder to check and record. Google sign-in findings
(Task 17) and APK issues (Tasks 12, 18) are appended below as those tasks run.

## Groq models (Task 4), checked 2026-12-12

Constant: `GROQ_MODELS` in `supabase/functions/_shared/groq.ts` = `openai/gpt-oss-120b`, then
`openai/gpt-oss-20b`.

- Both models are listed as **Production Models** on https://console.groq.com/docs/models.
- JSON object mode (`response_format: { type: 'json_object' }`) is documented for all models. It
  guarantees JSON syntax, not the schema, so the app validates every reply.
- GPT-OSS models return reasoning separately; the function sends `reasoning_effort: 'low'` and
  `include_reasoning: false` to keep replies short and fast.
- **Free tier: confirmed by Prince in the Groq console (2026-12-12).** Free-plan limits, the same
  for each model:

  | Model | Requests/min | Requests/day | Tokens/min | Tokens/day |
  | --- | --- | --- | --- | --- |
  | `openai/gpt-oss-120b` | 30 | 1,000 | 8K | 200K |
  | `openai/gpt-oss-20b` | 30 | 1,000 | 8K | 200K |
  | `qwen3.8-27b` | 30 | 1,000 | 8K | 200K |

  `qwen3.8-27b` is not used; it is a possible replacement if one of the GPT-OSS models leaves the
  free tier (change `GROQ_MODELS` only).
- The app's own cap (`ai_daily_cap`, default 100 calls/user/day) is far below 1,000 requests/day.
  The 8K tokens/min limit is the tighter one: a few large assistant calls in the same minute can hit
  a 429, which falls through to the second model, then to a 503 with the quota refunded.
- **Zero Data Retention: inference ZDR is enabled** (Prince, 2026-12-12), under
  https://console.groq.com/settings/data-controls.

## AI function: deployed (2026-12-12)

Prince set the `GROQ_API_KEY` secret, deployed `ai`, and one real call with his session returned
200 (Task 4 Step 3).

## Local Supabase stack (2026-12-12)

`npx supabase start` (CLI 3.x) currently fails pulling `postgrest:v17.1` ("not found" on all
registries), so the `ai` function could not be smoke-tested against a local stack. The handler,
Groq adapter and prompts are covered by Deno unit tests with stubbed dependencies; the quota
functions are covered by pgTAP (Task 2). Try `npm i -D supabase@latest` at the repo root if this
persists.

## Google OAuth client ids (Task 17, 2026-12-14)

Public identifiers, not secrets. There is no client secret anywhere, and none may be added.

- Web client: `950153486435-um7lsdels1e5d9b3b9p7dsfm1i37edcq.apps.googleusercontent.com`. The app
  reads it from `process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (set in the EAS `preview`
  environment) and passes it as `webClientId`.
- Android client: `950153486435-er6itq7v9qcdrf73qc9slo7u7qqn049r.apps.googleusercontent.com`, for
  package `app.doraemon.personal`. Google matches it by package and signing SHA-1; the app does not
  use it.
- Scopes: `https://www.googleapis.com/auth/gmail.readonly` and
  `https://www.googleapis.com/auth/calendar.readonly` only.
- Google sign-in needs the native module, so it does not work in Expo Go: the app says "Ye APK
  mein chalega" there.
