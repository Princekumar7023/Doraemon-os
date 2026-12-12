# Doraemon Plan 01: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Claude Code run:** the model and effort are tagged under each task heading (Opus 5.5 · High for security-critical tasks, Sonnet 5.5 · High for the rest); switch with `/model` before each task. Run the whole plan in Claude Code with `superpowers:executing-plans`, one task at a time, stopping after each task so Prince can check. One platform for the whole plan; do not hand tasks to another tool mid-plan.

**Goal:** Ship a signed-in, app-locked Android shell with a secured Supabase backend, a policy-enforcing AI gateway (Groq + Gemini, free tiers), nightly backups, an installable APK, and two feasibility spikes (SMS reading, Google OAuth).

**Architecture:** Expo app in `app/` talks only to Supabase (Auth, Postgres with RLS, Edge Functions). All model calls go through one Edge Function, `ai-gateway`, which authenticates the user, enforces a per-user daily cap, routes by task with fallback, and never lets sensitive tasks reach Gemini. No secrets ship in the APK.

**Tech Stack:** React Native + Expo (dev client / EAS), TypeScript, Expo Router, Zustand, TanStack Query, NativeWind, Jest (jest-expo); Supabase (Postgres, Auth, Edge Functions on Deno, pgTAP via `supabase test db`, pgvector); Groq and Gemini HTTP APIs; GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-11-nexus-life-os-design.md`. Roadmap: `docs/superpowers/plans/2026-12-11-doraemon-00-roadmap.md`.

## Global Constraints

- App name `Doraemon`; Android only; installed by sideloaded APK from an EAS internal build; no Play Store.
- Stack fixed: React Native + Expo, TypeScript, Expo Router, Zustand, TanStack Query, NativeWind; Supabase (Postgres, Auth, Storage, Edge Functions, Row Level Security, pgvector).
- Everything free: Groq free tier, Gemini free tier, Supabase free tier. No paid service.
- Secrets (Groq key, Gemini key, service-role key) never ship in the app. Only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are in the app.
- Every user-owned table has `user_id`, Row Level Security, stable uuid ids, soft delete via `deleted_at`.
- Public signup is disabled; accounts are created by invite/admin only.
- No finance, mail, health-log text or document/credential content goes to Gemini. Gemini is only for vision/long-document work and non-sensitive tasks (news digest).
- Online-first; no offline sync engine.
- Defaults: currency `INR`, time zone `Asia/Kolkata`, assistant replies in Hinglish.
- AI never executes destructive, financial or external actions without user confirmation; AI output is never presented as verified fact.
- No Doraemon character artwork anywhere; original icon and UI only.

## Review Focus

1. **Launch with no network:** the app opens to the shell with an offline banner and no crash or blank screen.
2. **Every AI provider down or quota exhausted:** the client gets a typed error, the rest of the app keeps working.
3. **Expired or revoked session:** user lands on sign-in, cached query data is cleared, no flash of the previous user's data.
4. **Sensitive task with all Groq models failing:** fails closed (error), never falls back to Gemini.
5. **Second user or stranger:** cannot read another user's rows, and cannot sign up without an invite.

## File Structure

```
app/                           Expo app (Android)
  app/                         Expo Router routes: _layout.tsx, lock.tsx, (auth)/sign-in.tsx,
                               (tabs)/{_layout,index,tasks,assistant,finance,more}.tsx
  src/lib/                     supabase.ts, secure-storage.ts, ai.ts, ai-types.ts
  src/features/auth/           store.ts, AuthGate.tsx
  src/features/lock/           pin.ts, lockStore.ts, LockGate.tsx
  src/features/shell/          moduleRegistry.ts, OfflineBanner.tsx
  src/ui/theme.ts              colour tokens, light/dark
  __tests__/                   Jest tests
supabase/
  config.toml
  migrations/                  SQL migrations
  tests/                       pgTAP tests
  functions/ai-gateway/        types.ts, routes.ts, policy.ts, router.ts, providers/{groq,gemini}.ts, index.ts + *_test.ts
scripts/                       create-user.sh, restore-check.sh
.github/workflows/{backup,ci}.yml
AGENTS.md, CLAUDE.md           rules any coding tool must follow
app/eas.json
docs/spikes/                   spike reports
```

---

### Task 1: Repo and Expo app scaffold

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:**
- Create: `.gitignore`, `app/` (via `create-expo-app`), `app/__tests__/config.test.ts`
- Modify: `app/app.json`, `app/package.json`

**Interfaces:**
- Produces: `npm run typecheck`, `npm test` in `app/`; Android package id `app.doraemon.personal`.

- [ ] **Step 1: Write the failing test** `app/__tests__/config.test.ts` (reads `app.json`):
```ts
const cfg = require('../app.json').expo;
test('app identity and platform', () => {
  expect(cfg.name).toBe('Doraemon');
  expect(cfg.platforms).toEqual(['android']);
  expect(cfg.android.package).toBe('app.doraemon.personal');
  expect(cfg.scheme).toBe('doraemon');
});
test('agent rules exist for any coding tool', () => {
  const fs = require('fs');
  const rules = fs.readFileSync(__dirname + '/../../AGENTS.md', 'utf8');
  expect(rules).toContain('docs/superpowers/plans/');
  expect(fs.readFileSync(__dirname + '/../../CLAUDE.md', 'utf8')).toContain('@AGENTS.md');
});
```
- [ ] **Step 2:** `git init` (skip if the folder is already a repo); create the app with `npx create-expo-app@latest app --template default` (TypeScript + Expo Router); install `zustand @tanstack/react-query nativewind tailwindcss expo-secure-store expo-local-authentication expo-crypto @supabase/supabase-js @react-native-community/netinfo` and dev deps `jest-expo @testing-library/react-native`. Run `cd app && npx jest __tests__/config.test.ts`. Expected: FAIL (name/platforms/package wrong).
- [ ] **Step 3:** Edit `app/app.json` to the values asserted above; add scripts `"typecheck": "tsc --noEmit"` and `"test": "jest"`; configure `jest-expo` preset; configure NativeWind per its Expo setup (tailwind config, babel preset, `global.css`). Delete template demo screens and assets you do not use. Create root `AGENTS.md` (rules for any coding tool: read the spec and the active plan under `docs/superpowers/` first; one task at a time; a task is done only when its tests pass and it is committed, and its checkbox is ticked in the plan file; never touch another plan's files; the active plan's Global Constraints are binding; never put secrets in the repo) and root `CLAUDE.md` containing the single line `@AGENTS.md`.
- [ ] **Step 4:** `cd app && npm test && npm run typecheck`. Expected: PASS, no type errors.
- [ ] **Step 5: Commit** `git add -A && git commit -m "chore: scaffold Expo app (Doraemon, Android only)"`

---

### Task 2: Core schema, RLS and the RLS guard test

**Claude Code run: Model: Opus 5.5 · High**

**Files:**
- Create: `supabase/config.toml` (via `supabase init`), `supabase/migrations/20261211000001_core_schema.sql`, `supabase/tests/00_rls_guard.test.sql`, `supabase/tests/01_core_rls.test.sql`

**Interfaces:**
- Produces tables (all with `id uuid primary key default gen_random_uuid()` unless noted, `created_at timestamptz default now()`):
  - `profiles(id uuid pk references auth.users on delete cascade, display_name text)`
  - `user_settings(user_id uuid pk references profiles, timezone text default 'Asia/Kolkata', currency text default 'INR', assistant_language text default 'hinglish', ai_daily_cap int default 100, updated_at)`
  - `activity_log(user_id, entity_type text, entity_id uuid, action text, meta jsonb default '{}')`
  - `entity_links(user_id, from_type text, from_id uuid, to_type text, to_id uuid, kind text)`
  - `ai_conversations(user_id, title text, deleted_at)`, `ai_messages(user_id, conversation_id references ai_conversations, role text, content text)`, `ai_memories(user_id, content text, deleted_at)`
  - trigger `handle_new_user` on `auth.users` inserting a `profiles` and `user_settings` row.
  - Extension `vector` enabled.
- Policy shape for every table with `user_id` (and `profiles.id`): select/insert/update/delete only where owner equals `auth.uid()`.

- [ ] **Step 1: Write the failing tests.** `00_rls_guard.test.sql`:
```sql
begin; select plan(1);
select is(
  (select count(*)::int from pg_tables t where t.schemaname='public'
    and (not t.rowsecurity or not exists
      (select 1 from pg_policies p where p.schemaname='public' and p.tablename=t.tablename))),
  0, 'every public table has RLS enabled and at least one policy');
select * from finish(); rollback;
```
`01_core_rls.test.sql` (pgTAP, two users created via `auth.users` inserts, switching `request.jwt.claims`): asserts (a) after creating user A, A has one `profiles` row and a `user_settings` row with `timezone = 'Asia/Kolkata'`, `currency = 'INR'`, `assistant_language = 'hinglish'`, `ai_daily_cap = 100`; (b) as A, `select count(*) from profiles` is 1 and A cannot select B's `ai_memories` (0 rows); (c) as A, inserting an `ai_memories` row with B's `user_id` fails; (d) as `anon`, selecting from `profiles` returns 0 rows.
- [ ] **Step 2:** `supabase start && supabase test db`. Expected: FAIL (tables missing).
- [ ] **Step 3:** Write the migration to the Interfaces above. Use `security definer` with `set search_path = ''` for `handle_new_user`.
- [ ] **Step 4:** `supabase db reset && supabase test db`. Expected: all PASS.
- [ ] **Step 5: Commit** `git add supabase && git commit -m "feat(db): core schema with RLS and RLS guard test"`

---

### Task 3: Invite-only accounts

**Claude Code run: Model: Opus 5.5 · High**

**Files:**
- Modify: `supabase/config.toml` (`[auth] enable_signup = false`)
- Create: `scripts/create-user.sh`, `supabase/functions/_tests/signup_test.ts`

**Interfaces:**
- Produces: `scripts/create-user.sh <email> <password>` creating a confirmed user through the Auth admin API using `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the environment (never committed).

- [ ] **Step 1: Write the failing test** (Deno, against the local stack): `signup_test.ts` asserts `POST {url}/auth/v1/signup` with the anon key returns a non-2xx status with `error_code` `signup_disabled`; then runs `create-user.sh friend@example.com 'Test-pass-123'` and asserts `POST /auth/v1/token?grant_type=password` with those credentials returns 200 and an `access_token`.
- [ ] **Step 2:** `deno test -A supabase/functions/_tests/signup_test.ts`. Expected: FAIL (signup currently allowed).
- [ ] **Step 3:** Set `enable_signup = false`; implement the script with `curl` to `POST /auth/v1/admin/users` (`email_confirm: true`).
- [ ] **Step 4:** `supabase stop && supabase start`, rerun the test. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "feat(auth): disable public signup, add admin create-user script"`

---

### Task 4: Supabase client, auth store, auth gate, sign-in

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:**
- Create: `app/src/lib/secure-storage.ts`, `app/src/lib/supabase.ts`, `app/src/features/auth/store.ts`, `app/src/features/auth/AuthGate.tsx`, `app/app/(auth)/sign-in.tsx`, `app/src/lib/queryClient.ts`
- Test: `app/__tests__/secure-storage.test.ts`, `app/__tests__/auth-store.test.ts`

**Interfaces:**
- Produces:
  - `secureStorage: { getItem(k: string): Promise<string|null>; setItem(k: string, v: string): Promise<void>; removeItem(k: string): Promise<void> }` backed by `expo-secure-store`, chunking values over 2000 bytes.
  - `supabase` client (`createClient` with `secureStorage`, `autoRefreshToken: true`, `persistSession: true`) from `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
  - `useAuthStore: { status: 'loading'|'signedOut'|'signedIn'; session: Session|null; signIn(email: string, password: string): Promise<{error: string|null}>; signOut(): Promise<void>; init(): () => void }`.
  - `queryClient` (TanStack `QueryClient`) exported for clearing on sign-out.

- [ ] **Step 1: Write the failing tests.** `secure-storage.test.ts` (mock `expo-secure-store` with a Map): `setItem('k', 'x'.repeat(5000))` then `getItem('k')` returns the same 5000 chars; `removeItem('k')` then `getItem('k')` is `null`. `auth-store.test.ts` (mock `supabase.auth`): with `getSession` returning null, after `init()` status is `'signedOut'`; with a session, `'signedIn'`; when the mocked `onAuthStateChange` fires `SIGNED_OUT` while signed in, status becomes `'signedOut'` and `queryClient.getQueryCache().getAll().length` is 0; `signIn` with a rejected credential resolves `{ error: 'Invalid email or password' }` (the raw provider message is not shown).
- [ ] **Step 2:** `cd app && npx jest secure-storage auth-store`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement the files to the signatures above. `AuthGate` renders nothing while `loading`, redirects to `/(auth)/sign-in` when `signedOut`. Sign-in screen: email and password fields, error text, no signup link.
- [ ] **Step 4:** Rerun the two tests and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "feat(app): supabase client, secure session storage, auth store and gate"`

---

### Task 5: App lock (biometric + PIN)

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:**
- Create: `app/src/features/lock/pin.ts`, `app/src/features/lock/lockStore.ts`, `app/src/features/lock/LockGate.tsx`, `app/app/lock.tsx`
- Test: `app/__tests__/pin.test.ts`, `app/__tests__/lock-store.test.ts`

**Interfaces:**
- Consumes: `secureStorage` (Task 4).
- Produces:
  - `setPin(pin: string): Promise<void>` (4 to 6 digits; stores salt and SHA-256 hash via `expo-crypto`, never the PIN), `verifyPin(pin: string): Promise<'ok'|'wrong'|'locked_out'>`; after 5 consecutive wrong attempts returns `'locked_out'` for 30 seconds.
  - `useLockStore: { locked: boolean; relockAfterMs: number /* 30000 */; onBackground(): void; onForeground(now?: number): void; unlockWithBiometrics(): Promise<boolean>; unlockWithPin(pin: string): Promise<boolean> }`. Cold start is locked when a PIN exists.

- [ ] **Step 1: Write the failing tests.** `pin.test.ts`: `setPin('12ab')` rejects; after `setPin('1234')`, `verifyPin('1234')` is `'ok'`; five `verifyPin('0000')` calls return `'wrong'` then the sixth `verifyPin('1234')` returns `'locked_out'`; after advancing fake timers by 30 000 ms it returns `'ok'`; the stored value contains neither `'1234'` nor a plain hash of `'1234'` without salt. `lock-store.test.ts`: unlocked store, `onBackground()` then `onForeground(now + 29_999)` keeps `locked === false`; `onForeground(now + 30_000)` sets `locked === true`; `unlockWithBiometrics()` true (mocked `expo-local-authentication`) sets `locked === false`.
- [ ] **Step 2:** `npx jest pin lock-store`. Expected: FAIL.
- [ ] **Step 3:** Implement. `LockGate` shows the lock screen over everything when `locked` (biometric prompt first, PIN as fallback). The lock screen is the only screen shown while locked, and no tab content is mounted.
- [ ] **Step 4:** Rerun tests and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "feat(app): biometric and PIN app lock"`

---

### Task 6: App shell, tabs, module registry, offline banner

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:**
- Create: `app/src/ui/theme.ts`, `app/src/features/shell/moduleRegistry.ts`, `app/src/features/shell/OfflineBanner.tsx`, `app/app/_layout.tsx`, `app/app/(tabs)/_layout.tsx`, `app/app/(tabs)/{index,tasks,assistant,finance,more}.tsx`
- Test: `app/__tests__/shell.test.tsx`

**Interfaces:**
- Produces: `MODULES: { key: string; title: string; route: string; enabled: boolean }[]` in this order: Projects, Calendar, Second Brain, Growth, Analytics, Vault, Automations, Settings. Only Settings has `enabled: true` in this plan. `More` lists enabled entries only. Personal CRM is not in the registry.
- Root layout nests providers in this order: `QueryClientProvider`, `AuthGate`, `LockGate`, `OfflineBanner`, tabs. Theme follows the system light/dark setting.

- [ ] **Step 1: Write the failing tests** `shell.test.tsx`: the tab bar renders exactly the labels `Home`, `Tasks`, `Assistant`, `Finance`, `More` in that order; `MODULES.map(m => m.title)` equals `['Projects','Calendar','Second Brain','Growth','Analytics','Vault','Automations','Settings']` and `MODULES.filter(m => m.enabled).map(m => m.title)` equals `['Settings']`; with `onlineManager.setOnline(false)` the shell still renders its tabs and shows the text `You're offline` (Review Focus 1).
- [ ] **Step 2:** `npx jest shell`. Expected: FAIL.
- [ ] **Step 3:** Implement. Tab screens are placeholders showing their title only (real content arrives in later plans). `OfflineBanner` reads TanStack `onlineManager` via `useSyncExternalStore`.
- [ ] **Step 4:** `npx jest && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "feat(app): tab shell, module registry, offline banner"`

---

### Task 7: AI task types, sensitivity policy, routes and router

**Claude Code run: Model: Opus 5.5 · High**

**Files:**
- Create: `supabase/functions/ai-gateway/types.ts`, `routes.ts`, `policy.ts`, `router.ts`
- Test: `supabase/functions/ai-gateway/router_test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `type AiTask = 'chat'|'parse_expense'|'parse_task'|'categorize'|'mail_summary'|'briefing'|'news_digest'|'meal_photo'`
  - `type ProviderId = 'groq'|'gemini'`; `interface Route { provider: ProviderId; model: string }`
  - `interface ChatMessage { role: 'system'|'user'|'assistant'; content: string }`
  - `interface CompletionRequest { messages: ChatMessage[]; json?: boolean; maxTokens?: number; images?: { mime: string; dataBase64: string }[] }`
  - `interface CompletionResult { text: string; model: string; provider: ProviderId }`
  - `class ProviderError extends Error { retryable: boolean }`, `class PolicyError extends Error`, `class AllModelsFailedError extends Error`
  - `type CompleteFn = (route: Route, req: CompletionRequest) => Promise<CompletionResult>`
- Produces (`policy.ts`): `SENSITIVE_TASKS: ReadonlySet<AiTask>` = every task except `news_digest` and `meal_photo`; `assertRouteAllowed(task: AiTask, route: Route): void` throws `PolicyError` if the task is sensitive and `route.provider === 'gemini'`.
- Produces (`routes.ts`): `routesFor(task: AiTask): Route[]` (ordered fallback chain), table values (all model ids live only in this file, validated against the live consoles at build time):
  - Groq chain for `chat`, `parse_expense`, `parse_task`, `categorize`, `mail_summary`, `briefing`: `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`.
  - `news_digest`: Gemini `gemini-3.1-flash-lite` then Groq `openai/gpt-oss-20b`. `meal_photo`: Gemini `gemini-3.1-flash-lite` only.
- Produces (`router.ts`): `runWithFallback(task: AiTask, req: CompletionRequest, complete: CompleteFn): Promise<CompletionResult>`.

- [ ] **Step 1: Write the failing tests** `router_test.ts` (Deno):
  - for every task in `SENSITIVE_TASKS`, `routesFor(task).every(r => r.provider !== 'gemini')`;
  - `routesFor('meal_photo')` equals `[{provider:'gemini', model:'gemini-3.1-flash-lite'}]`; `routesFor('chat')[0].model === 'openai/gpt-oss-120b'`;
  - `assertRouteAllowed('mail_summary', {provider:'gemini', model:'x'})` throws `PolicyError`; `assertRouteAllowed('news_digest', {provider:'gemini', model:'x'})` does not throw;
  - `runWithFallback('chat', …)` with a `complete` that throws `ProviderError(retryable=true)` for the first model returns the second model's result and calls `complete` exactly twice;
  - a `ProviderError(retryable=false)` is rethrown immediately after one call;
  - **fail closed (Review Focus 4):** `runWithFallback('parse_expense', …)` where every Groq call throws a retryable error throws `AllModelsFailedError` and a spy confirms no call was made with `provider === 'gemini'`.
- [ ] **Step 2:** `deno test supabase/functions/ai-gateway/router_test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the four files. `runWithFallback` calls `assertRouteAllowed` before each attempt and falls through only on retryable `ProviderError`.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "feat(ai): task types, sensitivity policy, routes and fallback router"`

---

### Task 8: Groq and Gemini provider adapters

**Claude Code run: Model: Opus 5.5 · High**

**Files:**
- Create: `supabase/functions/ai-gateway/providers/groq.ts`, `providers/gemini.ts`, `providers/index.ts`
- Test: `supabase/functions/ai-gateway/providers/providers_test.ts`

**Interfaces:**
- Consumes: types from Task 7.
- Produces: `groqComplete(route: Route, req: CompletionRequest, deps: { apiKey: string; fetch: typeof fetch }): Promise<CompletionResult>` (POST `https://api.groq.com/openai/v1/chat/completions`, `Authorization: Bearer`, `response_format: {type:'json_object'}` when `req.json`); `geminiComplete` with the same shape (POST `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, header `x-goog-api-key`, images sent as inline data parts); `makeComplete(env: { GROQ_API_KEY: string; GEMINI_API_KEY: string }): CompleteFn` dispatching on `route.provider`. HTTP 429 and 5xx become `ProviderError` with `retryable: true`; other non-2xx become `ProviderError` with `retryable: false`. Error messages never include the API key or request content.

- [ ] **Step 1: Write the failing tests** with a stub `fetch`: Groq request goes to the exact URL above with header `Authorization: Bearer test-key`, body `model` equals the route model and `response_format.type === 'json_object'` when `json: true`; a 200 response body is mapped to `CompletionResult` with `provider: 'groq'`; status 429 yields `ProviderError` `retryable === true`, status 400 yields `retryable === false`; Gemini request uses header `x-goog-api-key: test-key`, and an `images` entry appears as an `inlineData` part with the given `mime`; a thrown network error yields `ProviderError` `retryable === true`; for a 500 response whose body contains `"secret-prompt"`, `error.message` does not contain `test-key` or `secret-prompt`.
- [ ] **Step 2:** `deno test supabase/functions/ai-gateway/providers`. Expected: FAIL.
- [ ] **Step 3:** Implement. Manual step in this task: in the Groq console, turn on Zero Data Retention under Data Controls and note the date in `docs/spikes/ai-providers.md` together with the free limits shown on the Groq limits page and in Gemini AI Studio for the models in `routes.ts` (replace any model id that is not available on the free tier, and record the replacement in that file).
- [ ] **Step 4:** Rerun tests. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "feat(ai): groq and gemini adapters with error classification"`

---

### Task 9: Per-user AI quota and the gateway handler

**Claude Code run: Model: Opus 5.5 · High**

**Files:**
- Create: `supabase/migrations/20261211000002_ai_quota.sql`, `supabase/tests/02_ai_quota.test.sql`, `supabase/functions/ai-gateway/index.ts`, `supabase/functions/ai-gateway/handler.ts`
- Test: `supabase/functions/ai-gateway/handler_test.ts`

**Interfaces:**
- Consumes: `runWithFallback`, `makeComplete`, types (Tasks 7-8).
- Produces:
  - Table `ai_usage_daily(user_id, day date, calls int, primary key (user_id, day))` with RLS (owner can select only).
  - SQL functions callable by `authenticated` only: `consume_ai_quota() returns boolean` (atomically increments today's count in the user's `user_settings.timezone`; returns false and does not increment when `calls >= ai_daily_cap`), `refund_ai_quota() returns void`.
  - `handle(req: Request, deps: { getUserId(jwt: string): Promise<string|null>; consumeQuota(jwt: string): Promise<boolean>; refundQuota(jwt: string): Promise<void>; complete: CompleteFn }): Promise<Response>`. Request JSON `{ task: AiTask; messages: ChatMessage[]; json?: boolean; images?: {mime:string; dataBase64:string}[] }`. Responses: 200 `{text, model, provider}`; 401 `{error:'unauthorized'}`; 400 `{error:'bad_request'}`; 429 `{error:'quota_exceeded'}`; 503 `{error:'ai_unavailable'}` (after refunding the quota).

- [ ] **Step 1: Write the failing tests.** `02_ai_quota.test.sql`: with `ai_daily_cap` set to 2 for user A, `consume_ai_quota()` returns true, true, false; B's counter is independent (true); after `refund_ai_quota()` A can consume once more; `anon` cannot execute `consume_ai_quota`. `handler_test.ts` (stubbed deps): no `Authorization` header → 401; `task: 'nope'` → 400; `consumeQuota` false → 429 and `complete` never called; success → 200 body has `text` and quota consumed once; all models failing → 503 and `refundQuota` called once; response bodies never contain `GROQ_API_KEY` or `GEMINI_API_KEY` values; a request with `images` for a task other than `meal_photo` → 400.
- [ ] **Step 2:** `supabase test db` and `deno test supabase/functions/ai-gateway/handler_test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement migration, `handler.ts`, and `index.ts` (`Deno.serve` wiring real deps: user lookup via the Supabase Auth API with the caller's JWT, quota via RPC called with the caller's JWT, `complete` from `makeComplete(Deno.env)`). Set secrets with `supabase secrets set GROQ_API_KEY=... GEMINI_API_KEY=...` (manual, values never committed).
- [ ] **Step 4:** Rerun both test commands. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "feat(ai): per-user daily quota and authenticated ai-gateway handler"`

---

### Task 10: Client AI wrapper with typed errors

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:**
- Create: `app/src/lib/ai-types.ts`, `app/src/lib/ai.ts`
- Test: `app/__tests__/ai.test.ts`, `app/__tests__/ai-types-sync.test.ts`

**Interfaces:**
- Consumes: `supabase` (Task 4).
- Produces: `AiTask` (same union as the gateway) and `ChatMessage` (`{ role: 'system'|'user'|'assistant'; content: string }`), `callAi(req: { task: AiTask; messages: ChatMessage[]; json?: boolean }): Promise<{ text: string; model: string; provider: string }>`, classes `AiQuotaError`, `AiUnavailableError`, `AiOfflineError`, `AiAuthError` (all extend `Error`).

- [ ] **Step 1: Write the failing tests.** `ai.test.ts` (mock `supabase.functions.invoke`): HTTP 429 → rejects with `AiQuotaError`; 503 → `AiUnavailableError`; 401 → `AiAuthError`; a thrown network `FunctionsFetchError` → `AiOfflineError`; success → resolves `{text:'hi', model:'m', provider:'groq'}`. `ai-types-sync.test.ts`: reads `supabase/functions/ai-gateway/types.ts` as text, extracts the string literals of `type AiTask`, and expects them to equal the literals in `app/src/lib/ai-types.ts` (guards against drift).
- [ ] **Step 2:** `npx jest ai`. Expected: FAIL.
- [ ] **Step 3:** Implement. Callers in later plans must catch these errors; non-AI screens never call `callAi` on render.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "feat(app): client AI wrapper with typed errors and type-sync guard"`

---

### Task 11: Nightly backup and restore check

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:**
- Create: `.github/workflows/backup.yml`, `scripts/restore-check.sh`, `docs/backups.md`

**Interfaces:**
- Produces: workflow `backup` running daily at `30 20 * * *` UTC (02:00 IST) and on manual dispatch; `scripts/restore-check.sh <dump.sql.age> <age-identity-file>` exits 0 only if the dump decrypts, restores into a throwaway Postgres container, and `select count(*) from public.profiles` succeeds.

- [ ] **Step 1: Write the check first.** Create `scripts/restore-check.sh` (it is the test): decrypt with `age`, start `postgres` in Docker, restore with `psql`, run the count query, remove the container, exit non-zero on any failure.
- [ ] **Step 2:** Run it against a deliberately bad file: `./scripts/restore-check.sh /dev/null /dev/null`. Expected: non-zero exit.
- [ ] **Step 3:** Write `backup.yml`: install `postgresql-client` and `age`; `pg_dump` the `public` and `auth` schemas from secret `SUPABASE_DB_URL`; encrypt to public key in secret `BACKUP_AGE_PUBLIC_KEY`; upload as an artifact with `retention-days: 30`. Document in `docs/backups.md`: how to create the age key pair (private key kept offline by Prince), and that Storage files are not covered yet (added in Plan 09).
- [ ] **Step 4:** Locally: `pg_dump` the local Supabase DB, encrypt with a test key, run `restore-check.sh` on it. Expected: exit 0. Push to the private GitHub repo, trigger the workflow manually, download the artifact and run the same check. Expected: exit 0.
- [ ] **Step 5: Commit** `git add -A && git commit -m "feat(ops): nightly encrypted backup with restore check"`

---

### Task 12: EAS build profiles and installable APK

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:**
- Create: `eas.json` (in `app/`), `app/__tests__/eas-config.test.ts`
- Modify: `app/app.json` (plugins: `expo-router`, `expo-secure-store`, `expo-local-authentication`)

**Interfaces:**
- Produces: EAS profiles `development` (`developmentClient: true`, `distribution: 'internal'`, `android.buildType: 'apk'`) and `preview` (`distribution: 'internal'`, `android.buildType: 'apk'`); env vars for the two public Supabase values set per profile.

- [ ] **Step 1: Write the failing test** `eas-config.test.ts`: reads `eas.json`; expects `build.preview.distribution === 'internal'`, `build.preview.android.buildType === 'apk'`, `build.development.developmentClient === true`; and that no value anywhere in `eas.json` or `app.json` matches `/service_role|GROQ|GEMINI/i`.
- [ ] **Step 2:** `npx jest eas-config`. Expected: FAIL.
- [ ] **Step 3:** Create `eas.json`; run `eas init`; add plugins to `app.json`.
- [ ] **Step 4:** `npx jest`; then `eas build -p android --profile preview`, install the APK on Prince's phone. Manual checklist: invite user created by `scripts/create-user.sh` signs in; tabs show; PIN setup works; backgrounding 30 s relocks; airplane mode shows the offline banner. Expected: all pass.
- [ ] **Step 5: Commit** `git commit -am "build: EAS internal APK profiles"`

---

### Task 13: Spike — SMS capture feasibility (throwaway)

**Claude Code run: Model: Opus 5.5 · High**

**Files:**
- Create: `docs/spikes/2026-12-sms-capture.md`; throwaway branch `spike/sms-capture` (not merged)

**Interfaces:**
- Produces: a decision record that Plan 03 reads: one of `realtime_and_catchup` | `catchup_only` | `not_viable`, plus the Android version and phone model it was tested on.

- [ ] **Step 1:** Create branch `spike/sms-capture`. Add a local Expo module (`npx create-expo-module@latest --local`) in Kotlin with: manifest permissions `READ_SMS` and `RECEIVE_SMS`; a function `readRecentSms(sinceMs: number): Promise<{address:string; body:string; date:number}[]>` using the SMS content provider; a broadcast receiver for incoming SMS that appends to a local log file.
- [ ] **Step 2:** Build a development client APK (`eas build -p android --profile development`) and install it on Prince's phone. Record phone model and Android version.
- [ ] **Step 3:** Verify and record (yes/no plus notes) in the report: (a) on Android 13+ the permission is blocked until "Allow restricted settings" is enabled in App info, and the exact steps that fix it; (b) `readRecentSms(30 days ago)` returns bank/UPI messages and how long it takes; (c) a real incoming SMS is logged with the app open; with the app swiped away; with the screen off for 30 minutes; (d) whether battery optimisation exemption changes (c).
- [ ] **Step 4:** Write the decision record using this rule: (c) works with the app closed → `realtime_and_catchup`; only (b) works → `catchup_only`; neither → `not_viable` (finance ships with screenshot/PDF and day-end capture only). Save five redacted real bank SMS texts from Prince into the report as parser samples.
- [ ] **Step 5: Commit the report only** on `main`: `git checkout main && git checkout spike/sms-capture -- docs/spikes/2026-12-sms-capture.md && git commit -m "docs: SMS capture spike result"`

---

### Task 14: Spike — Google OAuth for Gmail and Calendar (throwaway)

**Claude Code run: Model: Opus 5.5 · High**

**Files:**
- Create: `docs/spikes/2026-12-google-oauth.md`; throwaway branch `spike/google-oauth`

**Interfaces:**
- Produces: a decision record for Plans 02 and 05: the consent-screen publishing status to use, the actual refresh-token behaviour, and the exact scopes: `https://www.googleapis.com/auth/gmail.readonly` and `https://www.googleapis.com/auth/calendar`.

- [ ] **Step 1:** In the Google Cloud project: enable Gmail API and Google Calendar API; configure the OAuth consent screen as External; add Prince's account as a test user; create an Android OAuth client and a Web client (the Web client is used for the server-side code exchange).
- [ ] **Step 2:** On branch `spike/google-oauth`, build a throwaway sign-in using `expo-auth-session` (authorization code + PKCE, `access_type=offline`, `prompt=consent`) that sends the code to a throwaway Edge Function, which exchanges it with the Web client secret (stored via `supabase secrets set`), stores the refresh token in a spike-only table with RLS, and then lists three Gmail message subjects and today's calendar events.
- [ ] **Step 3:** Record: it works in Testing status; the refresh token's behaviour after 8 days in Testing status (check on day 8 and write the result into the report); then switch publishing status to "In production" (unverified app), repeat the sign-in, note the warning screen text and whether refresh keeps working after 8 days.
- [ ] **Step 4:** Write the decision: use "In production (unverified)" if its refresh keeps working, else plan a weekly "reconnect Google" prompt (as in spec section 11, call 3). Record where refresh tokens must be stored in Plans 02 and 05: server-side only, encrypted (Supabase Vault or pgsodium), never in the app.
- [ ] **Step 5: Commit the report only** on `main` as in Task 13: `git commit -m "docs: Google OAuth spike result"`

---

### Task 15: CI on every push

**Claude Code run: Model: Sonnet 5.5 · High.** Do this task right after Task 9 (before Task 10), so every later task is checked automatically.

**Files:**
- Create: `.github/workflows/ci.yml`, `app/__tests__/ci-config.test.ts`

**Interfaces:**
- Produces: workflow `ci` triggered on `push` and `pull_request`, with three jobs: `app` (`npm ci`, `npm run typecheck`, `npm test` in `app/`), `functions` (`deno test supabase/functions`), `database` (`supabase start`, `supabase test db`). It needs no secrets.

- [ ] **Step 1: Write the failing test** `ci-config.test.ts` (uses the `yaml` dev dependency): parses `.github/workflows/ci.yml`; expects `on` to include `push` and `pull_request`, and `Object.keys(jobs)` to equal `['app','functions','database']`.
- [ ] **Step 2:** `cd app && npx jest ci-config`. Expected: FAIL.
- [ ] **Step 3:** Write `ci.yml` to the Interfaces above.
- [ ] **Step 4:** Rerun the test (PASS). Push a branch to the private GitHub repo and confirm all three jobs are green; then push a commit that deliberately breaks one test and confirm CI turns red; revert it.
- [ ] **Step 5: Commit** `git add -A && git commit -m "ci: run app, function and database tests on every push"`

---

## Plan 01 done when

CI is green on `main`; `supabase test db`, `deno test supabase/functions`, `cd app && npm test && npm run typecheck` all pass; the preview APK runs on Prince's phone; one backup artifact has been restored successfully with `restore-check.sh`; both spike reports exist; and an independent Opus 5.5 · High review of the branch finds no open security issue.
