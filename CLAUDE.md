@AGENTS.md

# Standing rules (prompts need not repeat them)

## Quality and secrets

- Quality comes first: the app must not break.
- No secrets in the repo, ever. Never read, print or copy `app/.env.local`.
- Run Expo checks with `EXPO_NO_DOTENV=1` so the CLI does not load it.

## Commands (inside `app/`)

```bash
npx jest --maxWorkers=4                              # screen tests can time out at the default workers
npm run typecheck
EXPO_NO_DOTENV=1 npx expo-doctor
EXPO_NO_DOTENV=1 npx expo export --platform android
```

At the repo root: `deno test supabase/functions`, `npx supabase test db` (local, needs Docker).

## Supabase (repo root)

- Migration: `npx supabase db push --dry-run --remote` must list ONLY the new migration, then
  `npx supabase db push --remote`.
- AI function: `npx supabase functions deploy ai`.

## UI

Follow `docs/design/ui-style-guide.md`.

## Git

- Commit per logical part. Never push.
- Never build an APK unless the task says so.

## Stack and conventions

- Expo (React Native, TypeScript, Expo Router), TanStack Query, zod, Supabase, Groq.
- Dates and times are India's: use the IST helpers in `@/lib/dates` and `useToday()`.
- Money is shown with `formatINR` (through `useAmounts()` on screens, so it can be hidden).
- Validate untrusted input (the AI's answers first of all) with a validator before use; zod is available.
- The AI only proposes; the app validates, and saves only after Confirm.
- Every user table: RLS with owner-only policies, its own `grant`, and soft delete (`deleted_at`).
- React Compiler is on: never use a non-null `!` on a value that can be null (the compiler may
  read it during render). Jest compiles app code the way Metro does (`app/jest.transformer.js`).

## Working method for big tasks

1. Read `docs/STATE.md` first, then only the plan section and files the task needs. Do not scan the repo.
2. Work in stages and commit each stage.
3. During a stage run only the relevant tests; run the full suite once, at the end.
4. Blocked after two attempts: stop and report.
5. Final report under 15 lines; phone check under 10 lines.
6. Keep `docs/STATE.md` true when the app's shape changes.
