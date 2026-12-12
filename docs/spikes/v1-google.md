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
- **Free tier: not confirmed from the docs.** The public rate-limit page shows a table with
  30 RPM / 1K RPD / 8K TPM / 200K TPD for both models, but it does not say clearly which plan that
  table is for. Prince to confirm on https://console.groq.com/settings/limits after creating the key
  (both models should appear with non-zero limits on the Free plan). If one is missing, replace it
  in `GROQ_MODELS` only.
- The app's own cap (`ai_daily_cap`, default 100 calls/user/day) is far below 1K RPD.
- Zero Data Retention: Groq says all customers may enable it; toggle under
  https://console.groq.com/settings/data-controls. Turn it on.

## AI function: manual steps still to do (Prince)

1. Confirm the Groq free-tier limits as above.
2. Set the `GROQ_API_KEY` secret and deploy `ai` (commands in the Task 4 hand-off).
3. One real call with Prince's session returns 200 (the last box of Task 4 Step 3).

## Local Supabase stack (2026-12-12)

`npx supabase start` (CLI 3.x) currently fails pulling `postgrest:v17.1` ("not found" on all
registries), so the `ai` function could not be smoke-tested against a local stack. The handler,
Groq adapter and prompts are covered by Deno unit tests with stubbed dependencies; the quota
functions are covered by pgTAP (Task 2). Try `npm i -D supabase@latest` at the repo root if this
persists.
