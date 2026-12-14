# Doraemon V1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (or superpowers:subagent-driven-development if Prince asks). Steps use checkbox (`- [ ]`) syntax for tracking. Tick each box in this file as you finish it.

**Claude Code run:** model and effort are tagged under each task heading; switch with `/model` before the task. One task at a time; stop after each task so Prince can check. Speed matters (target 3-4 days), so keep screens simple, but never skip the tests named in a task.

**Goal:** Ship a daily-use Android app (16 features) on the V2-compatible stack, in two APK drops.

**Architecture:** Expo app talks to Supabase (Auth, Postgres with RLS) and two Edge Functions: `ai` (Groq only, authenticated, per-user daily cap, fixed prompts server-side) and `news-digest` (RSS + Groq, cached per day). The AI only proposes; the app validates and saves after Prince confirms. Gmail and Calendar are read from the phone with Google Sign-In; nothing from Google is stored server-side.

**Tech Stack:** React Native + Expo (EAS internal APK), TypeScript, Expo Router, TanStack Query, NativeWind, zod, expo-notifications, @react-native-google-signin/google-signin; Supabase (Postgres, Auth, Edge Functions on Deno, pgTAP); Groq API; Jest (jest-expo).

**Spec:** `docs/superpowers/specs/2026-12-12-doraemon-v1-design.md`. V2 context: `docs/superpowers/specs/2026-12-11-nexus-life-os-design.md`.

## Remaining order (set 2026-12-13)

This order replaces any order suggested by task numbers: they are labels only.

- **(a) AI bundle:** briefing and learning card (Task 15), the two assistant fixes (Task 15: "Note: ..." must create a note, not a task; typing "New chat" must not claim a new chat started), web search with Tavily (Task 15b; its key is a Supabase secret, never in the app).
- **(b) Notes, Tasks, Habits and Focus pack:** habits and focus (Task 14); the Notes and Tasks additions have no task section yet.
- **(c) Money pack** (no task section yet): bills and due reminders, accounts, tags, split, merchants, category sparkline.
- **(d) Integrations:** News (Task 16), Gmail and Calendar (Task 17).
- **(e) Final checks, APK 2, tag `v1.0`** (Task 18, plus the APK re-checks left open in Task 12 Step 3).
- **(f) Bug and UI/UX pass,** including a semantic colour pass.
- **(g) Polish.**

## Global Constraints

- App name `Doraemon`; Android package `app.doraemon.personal`; scheme `doraemon`; Android only; sideloaded APK via EAS internal build.
- Everything free. Groq only for AI in V1 (no Gemini). Models: `openai/gpt-oss-120b`, fallback `openai/gpt-oss-20b` (confirm they are on Groq's free tier; if not, replace in one constant `GROQ_MODELS`).
- Secrets (Groq key, service-role key) never in the app or the repo; only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are in the app.
- Every user-owned table: `user_id uuid not null default auth.uid()`, RLS (owner only), uuid ids, soft delete via `deleted_at` where rows can be deleted. A guard test fails if any public table lacks RLS.
- Public signup disabled; the account is created by `scripts/create-user.sh`.
- AI never saves anything: it returns proposals; the app validates them and saves only after Prince taps Confirm. AI output is labelled as AI/estimate/suggestion, never as fact.
- Online-first; no offline sync. Non-AI screens must work when Groq is down.
- Defaults: currency INR, time zone `Asia/Kolkata`, assistant replies in Hinglish, water goal 3000 ml, calorie goal 2000 kcal, briefing 08:00, water reminders every 2 hours 09:00-21:00, AI daily cap 100.
- Fixed expense categories: `Food, Transport, Bills, Shopping, Health, Education, Entertainment, Rent, Savings, Other`; income categories: `Salary, Freelance, Gift, Other`.
- Original icon and UI only; no character artwork.

## Review Focus

1. **Groq down or daily cap reached:** typed error, the rest of the app keeps working.
2. **Malformed or hostile AI output** (negative amounts, huge numbers, unknown action types, non-JSON): validators reject it and nothing is saved.
3. **Another user or anonymous request reading Prince's rows:** blocked by RLS.
4. **Google sign-in expired or denied:** only Mail and Calendar show "Reconnect Google"; Home and all other screens still work.
5. **Date boundaries:** "today", day totals, streaks and reminders use `Asia/Kolkata`, not UTC (an expense logged at 00:30 IST counts as today).

## File Structure

```
app/                         Expo app
  app/                       routes: _layout.tsx, (auth)/sign-in.tsx, (tabs)/{index,tasks,money,assistant,more}.tsx,
                             more/{notes,health,habits,focus,learn,news,mail,settings}.tsx
  src/lib/                   supabase.ts, secure-storage.ts, ai.ts, dates.ts, categories.ts, auth.tsx
  src/features/<name>/       one folder per feature: hooks, validators, components
  __tests__/                 Jest tests
supabase/
  config.toml, migrations/, tests/ (pgTAP)
  functions/_shared/groq.ts, functions/ai/{handler,prompts,index}.ts, functions/news-digest/{handler,rss,index}.ts
scripts/create-user.sh
AGENTS.md, CLAUDE.md, app/eas.json
docs/spikes/v1-google.md
```

Shared names used across tasks: `todayIST(now?: Date): string` (YYYY-MM-DD in Asia/Kolkata), `istDayRange(day: string): { from: string; to: string }` (ISO UTC instants for that IST day), `formatINR(n: number): string`, `callAi<T>(task: AiTask, input: unknown, validate: (raw: unknown) => T): Promise<T>`, `type AiTask = 'parse_expenses' | 'estimate_meal' | 'assistant' | 'briefing' | 'learning_card' | 'saving_tips' | 'mail_digest'`, errors `AiQuotaError | AiUnavailableError | AiAuthError | AiOfflineError | AiBadResponseError`.

---

### Task 1: Repo and Expo scaffold

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/` (create-expo-app, default template with Expo Router), `.gitignore`, `AGENTS.md`, `CLAUDE.md`, `app/__tests__/config.test.ts`; modify `app/app.json`, `app/package.json`.

- [x] **Step 1: Write failing test** `config.test.ts`: `app.json` has `name 'Doraemon'`, `platforms ['android']`, `android.package 'app.doraemon.personal'`, `scheme 'doraemon'`; root `AGENTS.md` contains `docs/superpowers/plans/`; root `CLAUDE.md` contains `@AGENTS.md`.
- [x] **Step 2: Implement.** `git init` (skip if already a repo), create the app, install `@tanstack/react-query nativewind tailwindcss @supabase/supabase-js expo-secure-store @react-native-async-storage/async-storage expo-notifications expo-keep-awake zod @react-native-google-signin/google-signin` and dev deps `jest-expo @testing-library/react-native`. Configure NativeWind and jest. Scripts `typecheck` and `test`. Write `AGENTS.md`: read the spec and the active plan first; one task at a time; a task is done when its tests pass, it is committed and its checkboxes are ticked; never touch another plan's files; Global Constraints are binding; no secrets in the repo. `CLAUDE.md` is one line: `@AGENTS.md`.
- [x] **Step 3: Verify:** `cd app && npm test && npm run typecheck` → PASS.
- [x] **Step 4: Commit** `chore: scaffold Doraemon app`

---

### Task 2: Schema, RLS, signup off, create-user script

**Claude Code run: Model: Opus 5.5 · High**

**Files:** Create `supabase/config.toml` (via `supabase init`), `supabase/migrations/20261212000001_v1_schema.sql`, `supabase/tests/00_rls_guard.test.sql`, `supabase/tests/01_v1_rls.test.sql`, `scripts/create-user.sh`.

**Interfaces — tables** (all with `id uuid pk default gen_random_uuid()`, `created_at timestamptz default now()`, and `user_id uuid not null default auth.uid() references auth.users on delete cascade` unless noted; owner-only select/insert/update/delete policies):
- `user_settings(user_id pk, timezone default 'Asia/Kolkata', currency default 'INR', water_goal_ml int default 3000, calorie_goal int default 2000, briefing_time text default '08:00', ai_daily_cap int default 100, interests text default 'technology, money, health, productivity')` + trigger creating the row on new auth user.
- `tasks(title, notes, due_at timestamptz, priority smallint default 2 check (1..3), done_at, updated_at, deleted_at)`
- `transactions(kind check in ('expense','income'), amount numeric(12,2) check (amount > 0), category, note, occurred_on date, source text default 'manual', deleted_at)`
- `budgets(category, monthly_limit numeric(12,2) check (>0), unique(user_id, category))`
- `savings_goals(name, target numeric(12,2) check (>0), saved numeric(12,2) default 0, deleted_at)`
- `notes(title, body, folder default 'Inbox', updated_at, deleted_at)`
- `water_logs(ml int check (>0), logged_at timestamptz default now())`
- `meal_logs(description, calories int check (>=0), estimated bool default true, logged_at timestamptz default now())`
- `habits(name, archived_at)`, `habit_logs(habit_id references habits, day date, unique(habit_id, day))`
- `focus_sessions(task_id references tasks null, minutes int check (>0), started_at)`
- `daily_cache(user_id, kind text, day date, payload jsonb, primary key (user_id, kind, day))`
- `ai_usage_daily(user_id, day date, calls int default 0, primary key (user_id, day))` and functions `consume_ai_quota() returns boolean` (atomic increment in the user's time zone; false and no increment when `calls >= ai_daily_cap`) and `refund_ai_quota() returns void`, executable by `authenticated` only.
- `news_digests(day date primary key, items jsonb, created_at)`: no `user_id`; RLS select for `authenticated` only; no client write policy (the function writes with the service role).

- [x] **Step 1: Write failing tests.** `00_rls_guard.test.sql`: count of public tables lacking RLS or lacking a policy is 0. `01_v1_rls.test.sql`: new user gets `user_settings` with `timezone 'Asia/Kolkata'`, `currency 'INR'`, `water_goal_ml 3000`, `calorie_goal 2000`; user A cannot see B's `tasks`/`transactions`; A inserting a `tasks` row with B's `user_id` fails; inserting a `transactions` row with `amount = -5` fails; `anon` sees 0 rows in `tasks`; `consume_ai_quota()` with cap 2 returns true, true, false and B's counter is independent; an `authenticated` user cannot insert into `news_digests`.
- [x] **Step 2: Implement** the migration; set `enable_signup = false` in `supabase/config.toml`; write `scripts/create-user.sh <email> <password>` (Auth admin API with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the environment, never committed).
- [x] **Step 3: Verify:** `supabase start && supabase db reset && supabase test db` → all PASS; anon `POST /auth/v1/signup` is rejected with `signup_disabled`.
- [x] **Step 4: Commit** `feat(db): v1 schema with RLS, guard test, invite-only auth`

- **Done as built (Prince's run rules):** Supabase CLI 3.x is a root dev dependency (`npx supabase`) and writes `supabase/config.jsonc` (not `config.toml`); the account script is `scripts/create-user.mjs` (Node, for Windows). Stricter than above: `anon` has no table or function privileges at all (so anon reads `tasks` get permission denied), clients never hold TRUNCATE, `ai_usage_daily` and `ai_daily_cap` are written only by the quota functions/admin, categories are checked in the DB, and child rows (`habit_logs`, `focus_sessions`) can only reference the same owner's parent.

---

### Task 3: Auth, shell, dates

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/src/lib/{secure-storage,supabase,auth,dates,categories,queryClient}.ts(x)`, `app/app/_layout.tsx`, `app/app/(auth)/sign-in.tsx`, `app/app/(tabs)/{_layout,index,tasks,money,assistant,more}.tsx`; tests `app/__tests__/{dates,auth,shell}.test.ts(x)`.

**Interfaces:** `secureStorage` (get/set/remove over `expo-secure-store`, chunking values over 2000 bytes); `supabase` client (session in `secureStorage`, auto refresh); `AuthProvider` + `useAuth(): { status: 'loading'|'signedOut'|'signedIn'; session; signIn(email, password): Promise<{error: string|null}>; signOut(): Promise<void> }`; dates helpers from the shared names above; `CATEGORIES: { expense: readonly string[]; income: readonly string[] }` from Global Constraints.

- [x] **Step 1: Write failing tests.** `dates`: `todayIST(new Date('2026-12-11T19:00:00Z'))` is `'2026-12-12'`; `todayIST(new Date('2026-12-11T18:29:00Z'))` is `'2026-12-11'`; `istDayRange('2026-12-12')` equals `{ from: '2026-12-11T18:30:00.000Z', to: '2026-12-12T18:30:00.000Z' }`; `formatINR(1234.5)` is `'₹1,234.50'`. `auth`: no session → `'signedOut'`; on `SIGNED_OUT` event the query cache is cleared; bad password returns `{ error: 'Invalid email or password' }`. `shell`: tab labels are exactly `Home, Tasks, Money, Assistant, More`; the More screen lists `Notes, Health, Habits, Focus, Learn, News, Mail, Settings`; the shell renders with the network offline without throwing.
- [x] **Step 2: Implement.** Sign-in screen has email and password only, no signup link. Tabs are placeholders for now except sign-out in Settings stub.
- [x] **Step 3: Verify:** `cd app && npm test && npm run typecheck` → PASS.
- [x] **Step 4: Commit** `feat(app): auth, tab shell, IST date helpers`

- **Done as built:** `app/app/more/` has `_layout.tsx` and one placeholder per More screen (later tasks replace them; `settings.tsx` holds the sign-out stub), listed in `app/src/lib/more-screens.ts`. Tabs come from `expo-router/js-tabs`. The app opens from the stored session, so it stays signed in when it starts offline.

---

### Task 4: AI Edge Function and client

**Claude Code run: Model: Opus 5.5 · High**

**Files:** Create `supabase/functions/_shared/groq.ts`, `supabase/functions/ai/{handler,prompts,index}.ts`, `supabase/functions/ai/handler_test.ts`, `app/src/lib/ai.ts`, `app/__tests__/ai.test.ts`.

**Interfaces:**
- `groqJson(messages: ChatMessage[], deps: { apiKey: string; fetch: typeof fetch }): Promise<unknown>`: POST `https://api.groq.com/openai/v1/chat/completions` with `response_format: {type:'json_object'}`, tries `GROQ_MODELS` in order, falls through on HTTP 429/5xx or network error, throws `AiUnavailable` when all fail, parses the message content as JSON (throws `BadJson`). Error messages never contain the key or the prompt.
- `buildMessages(task: AiTask, input: unknown): ChatMessage[]` in `prompts.ts`: one system prompt per task, in Hinglish where user-facing, instructing JSON-only output in the shape the client validates: `parse_expenses → { entries: [{ kind, amount, category, note, date? }] }`; `estimate_meal → { items: [{ name, calories }], total }`; `assistant → { reply, actions: [...] }`; `briefing → { greeting, priorities: string[], summary }`; `learning_card → { title, body, tryIt }`; `saving_tips → { tips: string[] }`; `mail_digest → { items: [{ id, importance: 'high'|'normal'|'low', needsAction: boolean, summary }] }`. Prompts state: today's date is given in the input, amounts are INR, never invent data.
- `handle(req: Request, deps: { getUserId(jwt): Promise<string|null>; consumeQuota(jwt): Promise<boolean>; refundQuota(jwt): Promise<void>; groq: (m: ChatMessage[]) => Promise<unknown> }): Promise<Response>`; body `{ task, input }`; responses 200 `{ data }`, 401 `unauthorized`, 400 `bad_request` (unknown task or input over 20 000 characters), 429 `quota_exceeded`, 503 `ai_unavailable` (quota refunded).
- Client: `callAi` per the shared names, calling `supabase.functions.invoke('ai', …)`; maps 401 → `AiAuthError`, 429 → `AiQuotaError`, 503 → `AiUnavailableError`, network failure → `AiOfflineError`, a failing `validate` → `AiBadResponseError`.

- [x] **Step 1: Write failing tests.** `handler_test.ts` (Deno, stub deps): no auth header → 401; `task: 'nope'` → 400; input of 20 001 chars → 400; `consumeQuota` false → 429 and `groq` never called; success → 200 with `data`; Groq failing → 503 and `refundQuota` called once; bodies never contain the strings of the API key. Groq adapter test with stub fetch: first model returns 429 → second model used; both fail → throws; request has `response_format.type === 'json_object'` and header `Authorization: Bearer test-key`. `ai.test.ts`: status mapping above; `validate` that throws → `AiBadResponseError`; success returns the validated value.
- [x] **Step 2: Implement.** Manual: put the Groq key into Supabase secrets (`supabase secrets set GROQ_API_KEY=...`), turn on Zero Data Retention in the Groq console if available, deploy with `supabase functions deploy ai`, and note in `docs/spikes/v1-google.md` which models are on the free tier.
- [x] **Step 3: Verify:** `deno test supabase/functions` and `cd app && npx jest ai` → PASS; one real call against the deployed function with Prince's session returns 200.
- [x] **Step 4: Commit** `feat(ai): groq-only ai function with daily cap, typed client`

- **Done as built (Prince's run rules: no deploy, no remote project, no keys handled by the agent):** code and tests are done; `deno test supabase/functions` (31) and `npx jest ai` pass. Prince does the manual parts of Step 2 (secret, ZDR, deploy, confirm free-tier limits) and the real deployed call in Step 3. Prince deployed `ai` and the real call returned 200 on 2026-12-12, so Step 3 is ticked; free-tier limits and ZDR are recorded in `docs/spikes/v1-google.md`. Extra beyond the plan: tests also live in `_shared/groq_test.ts` and `ai/prompts_test.ts`; the gateway JWT check (`verify_jwt`, default on) stays on and the function also verifies the JWT with `auth.getUser`; the quota RPCs run as the caller (no service-role key in the function); a Groq 401/403 is not retried on the fallback model; replies that are not JSON fall through to the fallback model before `BadJson`; any Groq failure is a 503 with the quota refunded; a failed quota check is a 503 without calling Groq; non-POST is 405; responses carry only fixed error codes. Client: other HTTP statuses (400, 500, relay errors) map to `AiUnavailableError`; every `Ai*Error` has a short Hinglish `message` for banners.

---

### Task 5: Tasks

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/src/features/tasks/{queries.ts,logic.ts,TaskList.tsx,TaskForm.tsx}`, wire `app/app/(tabs)/tasks.tsx`; test `app/__tests__/tasks.test.ts`.

**Interfaces:** `type Task = { id: string; title: string; notes: string|null; due_at: string|null; priority: 1|2|3; done_at: string|null }`; `isDueToday(task: Task, today: string): boolean` (compares the IST date of `due_at`); `sortTasks(tasks: Task[]): Task[]` (not done first, then priority 1 before 3, then earlier `due_at`, no-due last); hooks `useTasks(filter: 'all'|'today'|'done')`, `useCreateTask()`, `useToggleTask()`, `useDeleteTask()` (soft delete sets `deleted_at`). Priority 1 is high.

- [x] **Step 1: Write failing tests:** `isDueToday` for `due_at '2026-12-11T19:00:00Z'` and today `'2026-12-12'` is true (00:30 IST); for `'2026-12-11T18:00:00Z'` is false; no `due_at` is false; `sortTasks` orders `[done p1, open p3 no-due, open p1 due tomorrow, open p1 due today]` into open p1 due today, open p1 due tomorrow, open p3 no-due, done p1.
- [x] **Step 2: Implement** screens: list with Today/All/Done filter, add form (title, due date and time picker, priority), tap to toggle, swipe or button to delete.
- [x] **Step 3: Verify:** `cd app && npm test` → PASS; on the dev build, a created task appears and survives app restart. (re-verified on 2026-12-12 after the grants fix)
- [x] **Step 4: Commit** `feat(tasks): task list with today filter and priorities`

- **Done as built:** Prince's on-phone check passed on 2026-12-12, so Step 3 is ticked. Date and time use `@expo/ui/community/datetime-picker` (no new dependency); the digits picked are always read as IST. Delete is a button with a confirm dialog. The screen opens on All; a task added from Today gets today's date. A date without a time is stored as 00:00 IST and shown as a date only. New shared hook `app/src/lib/useToday.ts` (IST today that rolls over while the app is open). Screen tests are in `app/__tests__/tasks-screen.test.tsx`, with a fake table in `app/test-utils/`.

---

### Task 6: Money (type or speak → preview → save)

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/src/features/money/{validators.ts,logic.ts,queries.ts,AddByText.tsx,MoneyScreen.tsx}`; test `app/__tests__/money.test.ts`.

**Interfaces:** `type ParsedEntry = { kind: 'expense'|'income'; amount: number; category: string; note: string; date: string }`; `validateParsedEntries(raw: unknown, today: string): ParsedEntry[]` (zod; drops invalid entries; amount must be finite, `> 0` and `<= 10_000_000`; unknown category becomes `Other`; missing `date` becomes `today`; a date after `today` becomes `today`; note truncated to 200 chars; at most 20 entries); `monthTotals(rows: {kind; amount; occurred_on}[], month: string /* 'YYYY-MM' */): { expense: number; income: number; net: number }`; `useAddTransactions()`; the add flow is `callAi('parse_expenses', { text, today }, v => validateParsedEntries(v.entries, today))` → preview list (editable, removable) → Confirm saves with `source: 'ai_text'`.

- [x] **Step 1: Write failing tests:** `validateParsedEntries` with `[{kind:'expense',amount:-5,category:'Food',note:'x'}]` returns `[]`; amount `'abc'` dropped; amount `1e12` dropped; category `'Chai'` becomes `'Other'`; no date becomes `today`; future date becomes `today`; 25 valid entries are cut to 20; `monthTotals` sums only rows in `'2026-12'` and `net = income - expense`.
- [x] **Step 2: Implement** Money tab: month totals, transaction list grouped by day, "Add" box (works with the keyboard mic), preview sheet with Confirm.
- [x] **Step 3: Verify:** `npm test` → PASS; typing "aaj 120 chai, 450 auto, 2000 Zomato" produces 3 previewed entries, Confirm saves 3 rows. (re-verified on 2026-12-12 after the grants fix)
- [x] **Step 4: Commit** `feat(money): expenses and income with AI text entry and preview`

- **Done as built:** Prince's on-phone check passed on 2026-12-12, so Step 3 is ticked. Entries are saved with `source: 'ai'` (preview) or `'manual'` (by hand): the database accepts only those, not `'ai_text'`. "Add by hand" uses the same editor and validator as the AI preview. Confirm is locked against a second tap, and each entry gets its id on the phone and is saved with one upsert, so a retry cannot duplicate. Delete is soft, behind a confirm dialog. The list shows the newest 1000 entries grouped by day; totals are today's spend and this IST month's spent, income and net. `validateParsedEntries` also rounds to paise, matches category names ignoring case (per kind), and treats impossible or pre-2000 dates as today; the preview says how many entries were left out. Extra files: `EntryEditor.tsx`, `app/__tests__/money-screen.test.tsx`, `app/test-utils/fake-transactions-table.ts`. `shell.test.tsx` got a 30 s timeout: its first test already failed on a cold Jest cache before this task.

---

### Task 7: Notes and quick capture

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/src/features/notes/{queries.ts,logic.ts,NotesScreen.tsx,NoteEditor.tsx}`, `app/app/more/notes.tsx`; test `app/__tests__/notes.test.ts`.

**Interfaces:** `matchesQuery(note: {title: string; body: string}, q: string): boolean` (case-insensitive, matches title or body, empty query matches all); hooks `useNotes(folder?: string, q?: string)`, `useSaveNote()`, `useDeleteNote()` (soft delete); `quickCapture(text: string)` saves into folder `Inbox` with the first line as title; a floating "+" quick-capture button available on Home and Notes.

- [x] **Step 1: Write failing tests:** `matchesQuery({title:'Gym plan', body:'legs'}, 'GYM')` true; `'LEGS'` true; `'yoga'` false; `''` true; `quickCapture('Idea: app\nmore text')` inserts `title 'Idea: app'`, `folder 'Inbox'`.
- [x] **Step 2: Implement** notes list with folders and search, editor, quick capture.
- [x] **Step 3: Verify:** `npm test` → PASS. (re-verified on 2026-12-12 after the grants fix)
- [x] **Step 4: Commit** `feat(notes): notes with folders, search and quick capture`

- **Done as built:** `npm test` passes; Prince's on-phone check passed on 2026-12-12. Notes are ordered by last save (`updated_at`), newest first, with IST dates. The app refuses an empty or whitespace-only note (the database would accept one) and text over the 100,000-character body limit, keeping it on screen. Each new note gets its id on the phone and is saved with an upsert, so a double tap or a retry cannot duplicate. Delete is soft, behind a confirm dialog; closing with unsaved text asks first. The editor and quick capture are full-screen modals. The list shows the newest 1000 notes, and search and folder filters run on the phone. A quick capture whose first line is over 500 characters keeps the whole text in the body. Home now has the "+" button over its placeholder (Task 10 keeps it). Extra files: `NoteSheet.tsx`, `QuickCapture.tsx`, `app/__tests__/notes-screen.test.tsx`, `app/test-utils/fake-notes-table.ts`.

---

### Task 7b: UI foundation

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/src/theme/`, `app/src/components/ui/`, `docs/design/ui-style-guide.md`, `docs/design/brand/` (the brand sheets), `app/__tests__/theme.test.ts`; restyle Tasks, Money, Notes, the tab bar, More and sign-in; modify `app/app.json` (icon, dark only) and `AGENTS.md`.

**Interfaces:** one theme file holds every colour, spacing, radius, font size and motion value; no raw hex in components. Shared components: `Screen, Tile, Button, Input, Chip, Row, EmptyState, Skeleton, Banner, BigNumber, Mascot`. Dark only. Rozha One for display and big numbers, Hind for body, system font as fallback. One icon set. No behaviour, data logic or tested business rule changes. Brand sheets in `docs/design/brand/` win over text; the robot in `app/assets/mascot/` replaces the sunflower, and the streak is 7 dots.

- [x] **Step 1: Tests.** `theme.test.ts` measures contrast for every text/background pair (body ≥ 4.5:1, large text ≥ 3:1, control edges ≥ 3:1) and fails below; no hex colour outside the theme; a missing mascot file renders nothing. All earlier tests still pass.
- [x] **Step 2: Build** the theme, components and restyled screens; write the style guide. **Verify:** `npm test`, `npm run typecheck`, `npx expo-doctor` and an Android bundle all pass.
- [x] **Step 3: Phone check** (Prince). Passed on 2026-12-12.
- [x] **Step 4: Commit** `feat(ui): design system and dark restyle`

**Done as built:** 370 tests, typecheck, expo-doctor (20/20) and the Android bundle pass, also with a mascot picture removed. Screens were also checked in Expo Go on an emulator against in-memory sample data (no Supabase project involved), which found and led to fixes for: a blank first screen after launch, money totals stuck at ₹0.00, and square corners on the main button's edge. `motion.test.tsx` covers the first two. `Tile` and `dayPartIST` are ready for Home (Task 10) and unused until then. A few tests changed only the on-screen copy they look for. Not checked on a real phone: frame rate and haptics. The app icon and splash show only in a built APK.

---

### Task 8: Water and calories

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/src/features/health/{validators.ts,logic.ts,queries.ts,HealthScreen.tsx}`, `app/app/more/health.tsx`; test `app/__tests__/health.test.ts`.

**Interfaces:** `validateMealEstimate(raw: unknown): { items: {name: string; calories: number}[]; total: number } | null` (each item calories integer 0-3000, total 1-5000, `total` recomputed as the sum of items and any mismatch with the model's total is ignored); `sumToday<T extends { logged_at: string }>(rows: T[], pick: (r: T) => number, today: string): number` (IST day); hooks `useAddWater(ml)` (quick buttons 250 and 500 ml), `useAddMeal()`; meal flow `callAi('estimate_meal', { text }, validateMealEstimate)` → preview showing "Estimate" → Confirm saves `estimated = true`.

- [x] **Step 1: Write failing tests:** `validateMealEstimate({items:[{name:'roti',calories:-1}],total:80})` is `null`; `{items:[{name:'dal',calories:150},{name:'roti',calories:100}],total:9999}` returns `total 250`; total over 5000 returns `null`; `sumToday` counts a row at `'2026-12-11T19:00:00Z'` for today `'2026-12-12'` and excludes `'2026-12-11T18:00:00Z'`.
- [x] **Step 2: Implement** Health screen: progress bars against `water_goal_ml` and `calorie_goal` from `user_settings`.
- [x] **Step 3: Verify:** `npm test` → PASS. (re-verified on 2026-12-12 after the grants fix)
- [x] **Step 4: Commit** `feat(health): water and calorie logging with AI estimate`

- **Done as built:** `npm test` (449), typecheck and an Android bundle pass; Prince's on-phone check passed on 2026-12-12, after both migrations were applied. **Deploy first:** `water_logs` and `meal_logs` had no `deleted_at`, so migration `20261212000002_health_soft_delete.sql` adds it (`npx supabase db push`); it has not been run against a database, and until it is, Health cannot load its entries. No Edge Function change. The screen shows today's (IST) entries, newest first. Water is +250 or +500 ml with Undo for the latest glass; a second tap on the same button within 600 ms is ignored. An AI estimate saves `estimated = true`; calories typed by hand (1-5000) save `estimated = false`. One bad item rejects the whole AI answer. If the goals cannot load, the defaults are shown and said to be. New shared component `ProgressBar`. Extra files: `MealEntry.tsx`, `app/__tests__/health-screen.test.tsx`, `app/test-utils/fake-health-tables.ts`.

- **Bug fix after Task 8 (every save failed):** the hosted project grants no table privileges on new tables, so signed-in users got `42501` on every table while local tests passed. Migration `20261212000003_client_grants.sql` adds the grants (**needs `npx supabase db push`**). `config.jsonc` now has `auto_expose_new_tables: false` so local matches hosted, and a guard test checks every policy has its grant. **Every new table needs its own `grant`** (Task 16 also needs one on `news_digests` for `service_role`). In the app, only a request that got no answer is called an internet problem (`app/src/lib/errors.ts`); mutations are always sent (`networkMode: 'always'`); development builds warn the error code and message in Metro.

---

### Task 8b: Edit everywhere

**Claude Code run: Model: Sonnet 5.5 · High**

**Goal:** nothing is locked to preset values or impossible to correct. Editing and custom input only, no new features. An edit uses the same limits as creating, updates the same row (the database sets `updated_at`), dates and times are IST, a double tap saves once, a failed save keeps what was typed, and the AI still saves nothing before Confirm.

**Audit** (a = type my own value, b = edit a saved entry, c = edit the AI's suggestion before Confirm). **GAP** = missing before this task, filled by it.

| Place | a | b | c |
| --- | --- | --- | --- |
| Tasks: form and list | yes (title, date, time; priority is 3 levels in the database) | **GAP**: title, date, time, priority | no AI |
| Money: text entry and preview | yes | n/a | yes already (kind, amount, category, note, date, remove) |
| Money: saved list | category is a fixed list (database and Global Constraints) | **GAP**: kind, amount, category, note, date | n/a |
| Notes: editor and quick capture | yes (folder is free text) | yes already | no AI |
| Health: water | **GAP**: only +250 / +500 | **GAP**: ml, time | no AI |
| Health: meals | yes (khud likho) | **GAP**: description, calories, time | **GAP**: description; item names and calories; add, remove |
| Settings: goals | **GAP**: not editable | **GAP** | no AI |
| More, sign-in | nothing saved | n/a | n/a |
| Home, Assistant, Habits, Focus, Learn, News, Mail | placeholders | n/a | Task 9 preview must be editable |

**Left as it is:**
- Money categories and kinds, and task priority, are fixed by the database.
- `tasks.notes` exists in the database but no screen sets or shows it, so there is nothing to correct.
- Health lists today only, so older water and meals cannot be opened (a history view would be new). A time edit changes the time, not the date.
- `meal_logs` stores a description and a total, not items: item edits change the total, item names are not kept.
- Time zone and currency stay IST and INR. `briefing_time` and `interests` have no screen until something reads them (Tasks 11 and 15). `ai_daily_cap` is admin only.

- [x] **Step 1: Tests first,** no network or Docker: screen tests for every gap (fake tables now check constraints on `update` too), unit tests for the new parsing, and `supabase/tests/02_updated_at.test.sql` for the migration.
- [x] **Step 2: Build** the gaps; `npm test`, `npm run typecheck` and an Android bundle pass.
- [x] **Step 3: Phone check** (Prince).
- [x] **Step 4: Commit** `feat: edit everywhere`

- **Done as built:** `npm test` (556), typecheck, `npx expo-doctor` (20/20) and the Android bundle pass; `npx supabase test db` (53) passes on a local database. **Deploy:** migration `20261212000004_updated_at_on_edits.sql` adds `updated_at` and its trigger to `transactions`, `water_logs`, `meal_logs` and `user_settings` (`npx supabase db push`). The app never sends the column, so editing also works before it is applied. Tasks have a pencil button (a tap still ticks them); Money and Health rows open on tap. The time picker is never put in a modal: each edit form takes over the screen, and Health keeps the list mounted underneath so half-typed text survives. A meal whose calories are changed after saving is no longer marked as an estimate. Extra files: `lib/picker.ts`, `health/{CustomWater,EditEntry,MealPreview}.tsx`, `settings/GoalsForm.tsx`, `__tests__/settings-screen.test.tsx`.
- **For later tasks:** Task 11 must also reschedule the reminder from `useUpdateTask`; Task 13 must also run the budget check after `useUpdateTransaction`.

---

### Task 8c: Accurate calories

**Claude Code run: Model: Sonnet 5.5 · High**

**Goal:** calorie numbers that are mostly accurate and the same every time. The AI is not the source of the numbers.

1. The AI only splits the text into items with a quantity and unit. The app works out calories as grams x kcal per 100 g from a local food table with household measures.
2. The table comes from IFCT 2017, then USDA FoodData Central, then Open Food Facts for packaged products; every row names its source, and nothing unverified is in it. At least 150 foods (`docs/design/food-table-sources.md`).
3. A food that is not in the table uses the AI's estimate, labelled "andaza (AI)"; table items are labelled "table se".
4. The preview shows grams and the assumed portion; each can be changed (grams, or small / medium / large) and the total recalculates. Nothing is saved before Confirm.
5. Zero or negative portions, more than 5000 kcal in a meal and empty text are rejected. No item is silently dropped.

- [x] **Step 1: Tests first,** no network or Docker: the table, matching, portions and the AI's answer (`__tests__/meal.test.ts`), the screen with fake tables and a mocked `callAi` (`__tests__/meal-screen.test.tsx`), and Deno tests for the prompt and temperature.
- [x] **Step 2: Build** it; `npm test`, `npm run typecheck` and an Android bundle pass.
- [x] **Step 3: Phone check** (Prince).
- [x] **Step 4: Commit** `feat(health): calories from a food table`

- **Done as built:** `npm test` (655), typecheck, `npx expo-doctor` (20/20), the Android bundle and `deno test supabase/functions` (35) pass. `supabase/tests/03_meal_items.test.sql` was **not run** (it needs Docker). The table has 245 foods; a fourth source, INDB, covers cooked Indian dishes the other three lack. **Deploy (done by Prince, 2026-12-12):** migration `20261212000005_meal_items.sql` (`meal_logs.items`) and the `ai` function with the new `estimate_meal` prompt at temperature 0. Prince's phone check passed: roti and chawal show "table se", unknown foods show "andaza (AI)", and portions and totals update. The AI still sends a guess for every item, since it cannot know the table; the app discards it for table foods. A saved meal whose calories are edited loses its item breakdown (a database trigger). The saved list and edit form do not show items.
- **For later tasks:** Task 9's meal action must go through `parseMeal` and `toDraftItems` (`health/meal.ts`), not save the model's calories.

---

### Task 8d: Splash and launch

**Claude Code run: Model: Sonnet 5.5 · High**

**Goal:** the app's launch looks hand-designed and calm, with no flash, jump or blank screen.

1. Native splash: solid `base`, the happy robot centred, no text, padded for Android 12's system splash. Icon and adaptive icon stay valid.
2. The native splash stays until the fonts and the saved session are ready, then fades (about 250 ms) into the first screen. Past about 600 ms an in-app copy of the splash takes over, same robot position, with "Doraemon" in Rozha One under it. No spinners; at most a slow bob. Reduce-motion: no animation.
3. Never blocks: after 4 s it carries on with the system font and shows sign-in or Home. A loading failure never leaves the splash up.
4. A cold start shows Home or sign-in fully visible (the Task 7b fix keeps working and is tested).

- [x] **Step 1: Tests first,** no network or Docker: the splash is hidden only when ready; the 4 s fallback; reduce-motion; a missing mascot file; a cold start through the real routes; the native splash settings match the theme and fit the Android 12 mask. No existing test deleted or weakened.
- [x] **Step 2: Build** it; `npm test`, `npm run typecheck` and an Android bundle pass.
- [x] **Step 3: Phone check** (Prince).
- [x] **Step 4: Commit** `feat(app): calm splash and launch`

- **Done as built:** the in-app copy of the splash lies over the app from the first frame, the native splash lifts off it with no fade of its own, and the copy does the 250 ms fade. This replaced a native fade that, on an Android 15 emulator release build, flashed the sign-in screen for a frame before the splash came back (twice in two runs; gone after the change). **Open:** on that slow software-rendered emulator the last step was recorded as a straight cut to sign-in, not a fade; check on the phone. Not checked on a device: Home after a signed-in start, the slow path with the name, reduce motion, the app icon on a launcher. No database, Edge Function or dependency change. `npm test` (861), typecheck, `npx expo-doctor` (20/20) and the Android bundle pass. Prince's phone check in Expo Go passed on 2026-12-13; what only an APK shows is checked in Task 12.

---

### Task 8e: Food table review

**Claude Code run: Model: Sonnet 5.5 · High**

**Goal:** cooked and restaurant-style dishes take believable values. Cooked dishes and prepared Indian food use INDB (or IFCT where it has the dish); USDA is for raw ingredients, packaged food and what the Indian sources lack. The Task 8c order (IFCT, USDA, INDB) was wrong for cooked dishes. No value is typed from memory, every row names its source, and a value that cannot be believed is dropped so the AI's estimate is used.

- [x] **Step 1: Tests first,** no network or Docker: `__tests__/food-table-review.test.ts` (the source of each changed row, the same calories for the same input, dropped foods go to the AI, plausible limits for every cooked dish).
- [x] **Step 2: Build:** regenerate the table and list every change over 15% in `docs/design/food-table-sources.md`; `npm test`, `npm run typecheck` and an Android bundle pass.
- [x] **Step 3: Phone check** (Prince).
- [x] **Step 4: Commit** `fix(health): take cooked-dish calories from Indian sources`

- **Done as built:** `npm test` (829), typecheck and the Android bundle pass. No app code, database or Edge Function change, so nothing to deploy. The table has 246 foods: 12 values changed by more than 15% and 8 by less, chicken biryani was removed, dal makhani and pav bhaji were added. Gulab jamun, jalebi, pakora, vada pav and kadhi could not be verified. INDB is kept out where its method fails (it counts all frying oil, and water that boils off): roti, puri, samosa, dosa, chai and others stay on USDA. Low values that are still doubtful are listed in the sources file. The generator is now in `scripts/food-table/`. The screen tests time out at Jest's default 11 workers when the PC is low on memory; `npx jest --maxWorkers=4` passed.

---

### Task 9: Assistant chat with confirmed actions

**Claude Code run: Model: Opus 5.5 · High**

**Files:** Create `app/src/features/assistant/{actions.ts,context.ts,AssistantScreen.tsx,ActionPreview.tsx}`; test `app/__tests__/assistant.test.tsx`.

**Interfaces:**
```ts
type ProposedAction =
  | { type: 'create_task'; title: string; due_at?: string; priority?: 1|2|3 }
  | { type: 'create_expense'; kind: 'expense'|'income'; amount: number; category: string; note: string; date?: string }
  | { type: 'create_note'; title: string; body: string }
  | { type: 'log_water'; ml: number }
  | { type: 'log_meal'; description: string; calories: number };
validateActions(raw: unknown, today: string): ProposedAction[]   // drops invalid; max 5; reuses Task 6/8 limits
buildContext(data: { tasks: Task[]; transactions: ...; water: ...; meals: ...; today: string }): string  // <= 2000 chars, excludes soft-deleted rows
applyAction(action: ProposedAction): Promise<void>               // only ever called from a Confirm press
```
Assistant call: `callAi('assistant', { messages (last 10), context, today }, raw => ({ reply: string, actions: validateActions(raw.actions, today) }))`.

- [x] **Step 1: Write failing tests:** `validateActions` drops `{type:'delete_everything'}`, `{type:'log_water', ml:-1}`, `{type:'log_water', ml: 100000}` (limit 2000), `{type:'create_expense', amount: 0}`; keeps valid ones and caps at 5; `buildContext` output length ≤ 2000 and contains no soft-deleted task title; component test: when the assistant returns a `create_task` action, `applyAction` is **not** called on receipt, and is called exactly once after pressing Confirm; pressing Dismiss never calls it.
- [x] **Step 2: Implement** chat UI with history kept on device for the session, preview cards for actions with Confirm and Dismiss, error banners for each `Ai*Error`.
- [x] **Step 3: Verify:** `npm test` → PASS; saying "kal 5 baje dentist ka task daalo" gives a task preview and Confirm creates it. (Phone check passed on 2026-12-13: task, expense and meal proposals were saved through Confirm.)
- [x] **Step 4: Commit** `feat(assistant): chat that proposes validated actions`

- **Done as built:** `npx jest --maxWorkers=4` (952), typecheck and `npx expo-doctor` (20/20) pass. No Edge Function, migration or dependency change, so nothing to deploy; no table for chat history (it lives in screen state for the session). Differences from the interfaces above: the AI's `log_meal` keeps only `description`; its calories are dropped, and the card asks `estimate_meal` for the same text and prices it through `parseMeal` and `toDraftItems` (table first, "andaza (AI)" only for foods the table lacks), so one meal proposal costs a second AI call. `applyAction(action, id)` takes the id chosen when the proposal arrived and upserts on it, so a double tap or retry saves once; it re-checks every field and money rows get `source 'ai'`. Every proposal can be edited before Confirm (tasks with the IST date and time pickers, money with kind, amount, category, note and date, notes, water, meal items and sizes). Dismiss is labelled Cancel. Water from the Assistant is capped at 2000 ml. The screen is the pilot of the new look: `v2` tokens in `theme.ts` (tested contrast pairs in `contrast.ts`), the "New direction (pilot)" section of the style guide, and the robot's face as the Assistant tab icon (`assets/mascot/tab-face.png`). Extra files: `assistant/{Orb,Glow,MealProposal,ui}.tsx`, `test-utils/fake-assistant-db.ts`.
- **Task 9b (fixes after the phone check):** the header stays clear of Expo's floating gear (development builds and Expo Go only; no screen of the app draws it), a "Nayi chat" button clears the chat (asks first if a proposal is open, waits while a reply or save is running), and the `assistant` prompt only ever proposes, sends unpriced food to `log_meal` and no longer asks for calories. `npx jest --maxWorkers=4` (961), `deno test` (39), typecheck and `npx expo-doctor` (20/20) pass. The `ai` function is deployed and the 9b phone check passed (Prince, 2026-12-13).
- **Task UI v2 (the pilot look on every screen):** looks only; no logic, data, API or navigation change. The `v2` tokens are now the theme and the old set is gone; the Assistant's own building blocks (`assistant/ui.tsx`) were folded into the shared components, and `Glow` moved to `components/ui/`. Task 10 builds Home from these (`Tile`, category colours, `dayTint`). `npx jest --maxWorkers=4`, typecheck, `npx expo-doctor` (20/20) and the Android bundle pass. The native splash changes only with the next APK (Task 12).
- [x] **UI v2 phone check** (Prince). Passed on the device on 2026-12-13.

---

### Task 10: Home screen (core)

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/src/features/home/{HomeScreen.tsx,cards.tsx}`; wire `app/app/(tabs)/index.tsx`; test `app/__tests__/home.test.tsx`.

**Interfaces:** cards `TodayTasksCard`, `TodaySpendCard`, `WaterCaloriesCard`, each rendering from the hooks of Tasks 5, 6 and 8 (briefing, learning card, news and meetings cards are added in Tasks 15, 16 and 17).

- [x] **Step 1: Write failing test:** with mocked hooks, Home shows the open tasks due today (not done ones), today's spend formatted with `formatINR`, and water/calories as `x / goal`; with zero data it shows empty states, not errors.
- [x] **Step 2: Implement** the screen and a quick-capture button (Task 7).
- [x] **Step 3: Verify:** `npm test` → PASS.
- [x] **Step 4: Commit** `feat(home): core home screen`
- [x] **Phone check** (Prince). Passed on the device on 2026-12-13.

- **Done as built (Prince's Task 10 run rules added to the above):** `npx jest --maxWorkers=4` (1007), typecheck, `npx expo-doctor` (20/20) and the Android bundle pass. No table, migration, dependency, Edge Function or prompt change, and no AI call on Home. Home has a greeting with today's date; today's and overdue open tasks (overdue means due on an earlier India day) with a done/total ring; today's and this month's spending with a seven-day chart; water and calorie rings; the latest two notes; and the "+". The tests run against in-memory tables, not mocked hooks. There is a fourth card, `NotesCard`, and `charts.tsx`, `logic.ts` and `TileEnter.tsx`. Under the splash the tiles only rise, never fade, so a cold start stays fully visible.
- **Fixed in the same run:** `formatINR` shows paise only when there are some; Notes has no "New note" button (the "+" saves into the folder being viewed, and the folder is changed by opening the note); the empty progress track is lighter; rows press with a flat tint (no Android ripple); the unselected Assistant tab shows the whole head.

---

### Task 11: Notifications and reminders

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/src/features/notifications/{schedule.ts,permissions.ts,SettingsScreen.tsx}`, `app/app/more/settings.tsx`; modify task create/toggle/delete hooks to call the scheduler; test `app/__tests__/notifications.test.ts`.

**Interfaces:** `ensureNotificationPermission(): Promise<boolean>`; `scheduleTaskReminder(task: Task): Promise<void>` (fires at `due_at`; if `due_at` is exactly 00:00 IST it fires at 09:00 IST that day; nothing is scheduled for past times or done tasks; id is the task id so rescheduling replaces); `cancelTaskReminder(taskId: string): Promise<void>`; `scheduleMorningBriefing(hhmm: string): Promise<void>` (daily, fixed text "Good morning — your briefing is ready"); `scheduleWaterReminders(startHour: number, endHour: number, everyHours: number): Promise<number>` (returns the count scheduled, replaces previous ones); `notifyBudget(category: string, status: 'warn'|'over'): Promise<void>` (immediate). Settings screen: toggles for each kind, briefing time, sign-out button.

- [x] **Step 1: Write failing tests** (mock `expo-notifications`): `scheduleWaterReminders(9, 21, 2)` schedules 7 notifications (09, 11, 13, 15, 17, 19, 21) and calling it twice leaves 7, not 14; `scheduleTaskReminder` for a task due in the past schedules nothing; a done task schedules nothing; a task due `2026-12-13T18:30:00Z` (00:00 IST) is scheduled for 09:00 IST, i.e. `2026-12-14T03:30:00Z` (18:30 UTC on the 13th is the 14th in India); `cancelTaskReminder` cancels by task id.
- [x] **Step 2: Implement** with `expo-notifications` local scheduling and an Android notification channel named `reminders`.
- [x] **Step 3: Verify:** `npm test` → PASS.
- [x] **Step 4: Commit** `feat(notifications): task, briefing and water reminders`
- [x] **Phone check** (Prince). Passed on 2026-12-13, except the re-checks on the real APK (Task 12 Step 3), which stay open until the final APK.

- **Done as built:** `npx jest --maxWorkers=4` (1075), typecheck, `npx expo-doctor` (20/20), the Android bundle and `npx supabase test db` (67, local) pass. No new table, dependency, Edge Function or `app.json` change. Not yet seen on a device. **Deploy first:** migration `20261213000001_reminder_settings.sql` adds four switches to `user_settings` (`npx supabase db push`); until then Settings cannot load them and nothing is scheduled. Instead of each task hook calling the scheduler, `ReminderSync` (root layout) watches the cached task list and settings and reconciles Android's pending reminders, so every way a task changes is covered, including the Assistant's Confirm and a rolled-back change. The 60 soonest tasks are scheduled. A reminder Android is late with is left to arrive. Sign-out removes them all. The app asks for permission once after sign-in; later only from Settings. All switches start on. Without the exact-alarm permission Android may deliver late. Extra files: `notifications/{prefs.ts,ReminderSync.tsx}`, `components/ui/ToggleRow.tsx`, `__mocks__/expo-notifications.ts`, `__tests__/reminder-sync.test.tsx`, `supabase/tests/04_reminder_settings.test.sql`. Also fixed: Home's "+" covered today's spending bar; the chart now stops short of its column (bottom space could not fix it, as the chart's height on screen is set by what is above it).
- **For later tasks:** Task 13 calls `notifyBudget` and changes the "Budget alerts" line in Settings; Task 15 removes "Briefing card abhi aana baaki hai" from Settings; Task 12 adds the `expo-notifications` plugin with a white notification icon (without one Android shows a plain square), and if reminders are late on the APK, decides on the `USE_EXACT_ALARM` permission.

---

### Task 12: APK drop 1 (core)

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/eas.json`, `app/__tests__/eas-config.test.ts`; modify `app/app.json` (plugins `expo-router`, `expo-secure-store`, `expo-notifications`).

**Interfaces:** EAS profiles `preview` (`distribution: 'internal'`, `android.buildType: 'apk'`) and `development` (`developmentClient: true`, same distribution and build type); `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` set per profile in `eas.json` (public values only).

- [x] **Step 1: Write failing test:** `eas.json` has `build.preview.distribution === 'internal'`, `build.preview.android.buildType === 'apk'`; no string in `eas.json` or `app.json` matches `/service_role|GROQ/i`.
- [x] **Step 2: Implement** the config; `eas init`; deploy the `ai` function; create Prince's user with `scripts/create-user.sh`; `eas build -p android --profile preview`.
- [ ] **Step 3: Verify (manual checklist on Prince's phone):** sign-in works; a task with a reminder fires; "chai 20" style text creates a previewed expense that saves; a note saves; water and a meal log; the assistant proposes and confirms a task; Home shows today; airplane mode does not crash the app and shows AI offline errors only where AI is used. Record issues in `docs/spikes/v1-google.md` under "APK 1 issues".
  - Also verify native splash, splash-to-app fade, offline cold start and launcher icon in the APK (from Task 8d).
  - Re-check notifications on the real APK, not only in Expo Go (from Task 11): the permission prompt, a task reminder with the app closed, the morning and water reminders, a reminder after restarting the phone, and how late battery saving makes them.
  - Open until the final APK (APK 2).
- [x] **Step 4: Commit** `build: EAS internal APK profiles (APK 1)`
- **Late reminders (found on APK 1, fixed in versionCode 2):** no exact-alarm permission was declared, so `expo-notifications` 58.1.11 used the inexact `setAndAllowWhileIdle`. `app.json` now declares `USE_EXACT_ALARM` and `SCHEDULE_EXACT_ALARM`, every reminder uses `delivery: 'alarmClock'` (`setAlarmClock`; the status bar shows an alarm icon while one is pending), each run of the app sets pending alarms again (a force stop drops them but not the library's saved list), the channel is `reminders-v2` with vibration, and Settings has a 1-minute test reminder. **Before any Play Store release:** remove `USE_EXACT_ALARM` (Play allows it only for alarm and calendar apps), ask for `SCHEDULE_EXACT_ALARM` in the app, and keep `alarmClock` only where it is justified.

**APK 1 is Prince's start-using milestone (features 1-6 and 15's task, water and morning reminders).** What follows it is in "Remaining order" above.

- **Done as built (Prince's run rules):** `npx jest --maxWorkers=4` (1083), typecheck, `npx expo-doctor` (20/20), `npx expo export --platform android` with `EXPO_NO_DOTENV=1` and the EAS build pass (build `d6c12d5e-a12d-4ebd-abbc-50b9ca832d12`, commit `e707463`). Only the `preview` profile exists (no `development` profile: it needs `expo-dev-client`). The Supabase values are not in `eas.json`; they come from the EAS `preview` environment. Version 1.0.0, `versionCode` 1, taken from `app.json` (`appVersionSource: local`), so **raise `versionCode` for each new APK**. The `expo-notifications` plugin adds the white robot icon (`scripts/make-notification-icon.mjs`) tinted gold. No permission was added: the library already declares `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED`. Exact alarms are not declared, so Android may deliver a reminder late; if the phone check shows that, add `USE_EXACT_ALARM` and `SCHEDULE_EXACT_ALARM` and rebuild. The adaptive icon and native splash were already configured. EAS holds the signing keystore (Task 17 needs its SHA-1).

---

### Task 13: Budgets, savings goal, AI saving tips

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/src/features/budgets/{logic.ts,queries.ts,validators.ts,BudgetsScreen.tsx}`; modify Money add flow to call the budget check after saving; test `app/__tests__/budgets.test.ts`.

**Interfaces:** `budgetStatus(spent: number, limit: number): 'ok'|'warn'|'over'` (`warn` when `spent >= 0.8 * limit`, `over` when `spent >= limit`; throws on `limit <= 0`); `goalProgress(saved: number, target: number): number` (0 to 1, clamped); `validateTips(raw: unknown): string[]` (strings only, each trimmed and cut to 200 chars, at most 5, empties dropped); `shouldNotify(key: string, status: 'warn'|'over'): Promise<boolean>` (once per category, status and month, remembered in AsyncStorage); tips flow `callAi('saving_tips', { last30Days: category totals, income, today }, validateTips-wrapper)`, shown under a heading "AI suggestions (not financial advice)".

- [x] **Step 1: Write failing tests:** `budgetStatus(79, 100)` is `'ok'`, `(80, 100)` `'warn'`, `(100, 100)` `'over'`, `(150, 100)` `'over'`, `(1, 0)` throws; `goalProgress(500, 1000)` is `0.5`, `(2000, 1000)` is `1`, `(-5, 1000)` is `0`; `validateTips` of 8 strings returns 5, drops `''` and numbers; `shouldNotify` returns true first time then false for the same key.
- [x] **Step 2: Implement** budgets per category with progress bars, a savings goal card, an "Get suggestions" button, and `notifyBudget` from Task 11 when crossing thresholds.
- [x] **Step 3: Verify:** `npm test` → PASS; a budget of 100 on Food crossed by a 90 expense shows one warning notification.
- [x] **Step 4: Commit** `feat(budgets): limits, savings goal and AI saving suggestions`
- [x] **Phone check** (Prince). Money insights and budgets passed on 2026-12-13.
- [x] **Fixes after the phone check,** passed by Prince on 2026-12-13: the new savings goal crash (`fe8d8b8`), saving tips that say something new (`0c45f03`), the danger red for "over budget" (`e9d2be8`).

- **Done as built (Prince's run rules added to the above):** Money has a month switcher, a spend ring with budget share and safe-to-spend, a hide-amounts setting kept on the phone, and Transactions, Categories (donut and a ring per category, in place of the progress bars) and Trends tabs. "Budget aur bachat" holds the whole-month and category budgets, one savings goal and "AI suggestion". Home's money card says "x% of budget used". Alerts come from `BudgetSync` (root layout), which watches the cached entries and budgets, so `dueAlerts` and `checkBudgets` replace `shouldNotify` and the Money add flow is unchanged. `validateTips` returns `{text, category?, limit?}`; the AI is sent this and last month's category totals and the budgets (no income, no notes), and a suggested limit is saved only after a preview and Confirm. Past months are measured against today's budgets. Migration `20261213000002_budgets_goal.sql` (budget soft delete and `Overall`, goal date, one live goal) and the changed `saving_tips` prompt both need deploying. `npx jest --maxWorkers=4` (1241), `deno test`, typecheck, `npx expo-doctor`, the Android bundle and `npx supabase test db` (85, local) pass. No new dependency. Not yet seen on a device.

---

### Task 14: Habits and focus timer

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `app/src/features/habits/{logic.ts,queries.ts,HabitsScreen.tsx}`, `app/src/features/focus/{useFocusTimer.ts,FocusScreen.tsx}`, `app/app/more/{habits,focus}.tsx`; tests `app/__tests__/{habits,focus}.test.ts`.

**Interfaces:** `computeStreak(days: string[], today: string): number` (counts consecutive days back from `today`; if `today` is not logged the count starts from yesterday; duplicates ignored; any gap ends it); `useFocusTimer(opts: { focusMin: 25; breakMin: 5; onComplete: (minutes: number) => void })` returning `{ phase: 'idle'|'focus'|'break'; secondsLeft: number; start(): void; stop(): void }`; keeps the screen awake via `expo-keep-awake`; saves a `focus_sessions` row on completion.

- [ ] **Step 1: Write failing tests:** `computeStreak(['2026-12-12','2026-12-11','2026-12-10'], '2026-12-12')` is `3`; `(['2026-12-11','2026-12-10'], '2026-12-12')` is `2`; `(['2026-12-12','2026-12-10'], '2026-12-12')` is `1`; `([], …)` is `0`; duplicates of `'2026-12-12'` count once; focus (fake timers): after `start()` and 1500 seconds `phase` is `'break'` and `onComplete` was called once with `25`; `stop()` during focus does not call `onComplete`.
- [ ] **Step 2: Implement** habit list with one-tap check for today and streak badges, focus screen with optional task link.
- [ ] **Step 3: Verify:** `npm test` → PASS.
- [ ] **Step 4: Commit** `feat(habits): habit streaks and focus timer`

---

### Task 14b: Notes, Tasks, Habits and Focus pack

**Claude Code run: Model: Sonnet 5.5 · High** (set 2026-12-14). Covers Task 14 too and replaces its interfaces where they differ (no break phase: presets 15/25/45 and custom).

**Stages, one commit each:**

- [x] **1. Carry-over fixes:** learning card title in sentence case with a tighter line height (prompt too); a note's title from its first useful line, never a generic word; the briefing never repeats task names, skips junk titles, one sentence and one nudge.
- [x] **2. Notes:** folders (create, rename, delete with notes kept in "Sab notes", counts, picker), Recently Deleted for notes and tasks (restore, delete forever, purge after 30 days), app-level lock (`expo-local-authentication`), sort, search, reminders. Migration `..._notes_folders_trash`.
- [x] **3. Tasks:** repeat (daily, weekly, weekdays, monthly), Banner or Alarm style, search over title and notes. Migration `..._task_repeat`.
- [x] **4. Habits:** icons, one-tap tick, streaks, month heatmap, milestones, reminders, Home tile, motivation lines, streak figures in the briefing. Migration `..._habits`.
- [x] **5. Focus timer:** timed from its start instant, end notification, sessions saved once, today's total and a 7-day chart. Migration `..._focus_sessions`.
- [x] **6. Verify:** full Jest run, typecheck, expo-doctor, export, `deno test supabase/functions`, `npx supabase test db`, dry-run lists only the four new migrations. Update STATE.md and the style guide.

---

### Task 14c: Money pack (bills, accounts, tags, split, merchants)

**Claude Code run: Model: Sonnet 5.5 · High** (set 2026-12-14). No push, deploy or APK.

**Decisions:**
- Splits are a `splits` jsonb column on the transaction (one row, saved in one statement), checked by the database: 2 to 5 parts, categories of its kind, adding up to the amount. `category` holds the biggest part's.
- Tags are a `text[]` column (at most 5, no case-insensitive repeats), saved in lower case without "#".
- `account_id` is optional; none (old rows, the Assistant) or a removed account counts under the default "Cash", which every user gets and cannot lose.
- A bill is paid by one database function, so the expense and the next due date save together, once. A repeating bill's days come from its first one (31st: month end, then back to the 31st).
- Bill reminders: 09:00 IST on the reminder day, the next three cycles, under the "Task reminders" switch.
- "vs last month" compares the running month with the same days of the last one. Red for up and green for down is Prince's choice and always comes with the words.

**Stages, one commit each:**

- [x] **1. Database:** migrations `..._accounts_tags_splits` and `..._bills`, pgTAP tests.
- [x] **2. Accounts, tags and split:** data layer, editor, Accounts tab, tag filter; split parts in category totals, budgets, donut and briefing.
- [x] **3. Bills:** Bills tab, mark as paid, reminders, Home chip, briefing counts and names (prompt: `ai` needs a deploy).
- [x] **4. Merchants and visuals:** Merchants tab, category sparkline and chip, spend calendar, top 3.
- [x] **5. Verify:** full Jest, typecheck, expo-doctor, export, deno, pgTAP, dry-run lists only the new migrations; STATE.md and the style guide.
- [ ] **Phone check** (Prince).

---

### Task 15: Daily briefing, learning card and two assistant fixes

**Claude Code run: Model: Sonnet 5.5 · High** (updated 2026-12-14 to match Prince's prompt)

**Files:** Create `app/src/features/daily/{cache,validators,logic,queries}.ts`, `{BriefingCard,LearnCard,LearnScreen}.tsx`, `app/src/features/assistant/commands.ts`, `supabase/functions/ai/learning.ts`; modify Home, Settings, `ReminderSync`, `AssistantScreen`, `prompts.ts`; `app/app/more/learn.tsx` shows the learning card. Tests: `app/__tests__/{daily,daily-cards,assistant-commands}.test.ts(x)`, Deno tests beside the function.

**Daily briefing:**
- Inputs: today's and overdue tasks (titles), yesterday's and this month's money, water and calories. No habits.
- Output `{ lines: string[] (1-3 short sentences), nudge: string }`: what matters today plus one useful nudge, never a list of raw numbers.
- Cached for the IST day in `daily_cache`; a refresh button forces a new one. A day with no tasks, money, water or food makes no AI call and shows a friendly empty card.
- Home hero card: day-part header and icon; three chips with mini rings (tasks left, spent today against usual, water) that open their screens; lines fade in one by one; a gold nudge; shimmer skeleton; error (mascot, "Dobara try karo"), offline and empty states.
- Settings loses "Briefing card abhi aana baaki hai"; tapping the briefing reminder opens Home.

**Learning card:**
- Output `{ topic, title, lines: string[] (2-3) }` from `user_settings.interests` and the last 7 titles (kept in the cached payload). The function asks once more if a title repeats, then fails (quota refunded).
- One per day, "Aur ek" makes another within the daily AI quota. Teal tile with a Phosphor icon, topic chip, Rozha One title, "din ka card" label; old card slides out left, new one in from the right.

**Assistant fixes (committed on their own, both handled in the app with no AI call):**
- "Note: ...", "note karo ...", "yaad rakhna ..." (and Hinglish variants) propose a `create_note` from the user's own words.
- "New chat" / "naya chat" typed alone runs the real "Nayi chat" action (which asks first if a proposal is open).

- [ ] **Step 1: Write failing tests:** note and new-chat commands with Hinglish variants and near misses; `getOrCreateDaily` calls `generate` once per kind and day, `force: true` calls it again; validators reject wrong shapes; the cards' states; the repeated-title retry (Deno).
- [ ] **Step 2: Implement.** AI failure on a card leaves the rest of Home working.
- [ ] **Step 3: Verify:** `npm test`, `npm run typecheck`, `deno test supabase/functions` → PASS. A prompt change needs `supabase functions deploy ai`.
- [ ] **Step 4: Commit** per logical part.
- [x] **Phone check** (Prince). Passed on 2026-12-14 for the briefing, learning card, note command and new chat.

---

### Task 15b: Web search

**Claude Code run: Model: Sonnet 5.5 · High**

**Files:** Create `supabase/functions/_shared/tavily.ts`, `supabase/functions/ai/web.ts` (with Deno tests), `supabase/migrations/20261214000001_search_quota.sql`, `supabase/tests/06_search_quota.test.sql`, `app/src/features/assistant/{web.ts,WebAnswerCard.tsx}`, `app/__tests__/assistant-web.test.tsx`; modify the AI handler, prompts and `AssistantScreen`.

**Flow:**
1. The `assistant` task answers with `live: true` only when the question needs live facts (score, news, price, weather, current facts). The app ignores it for questions about the user's own tasks, money, notes or water.
2. The app then shows "Web par dekh raha hoon..." and calls the `web_search` task with `{ question, today }` only: the question is the current message, at most 200 characters. No notes, tasks, money or chat history.
3. The function counts the search (900 a month, IST months, in the database), asks Tavily (8 second timeout), and has Groq answer from the results alone. It returns `{ status: 'ok'|'capped'|'failed', answer, sources: [{ name, url }] }`; source names and links come from Tavily's URLs, never from the model.
4. Web text can never create or change an action: the web answer carries none, and later turns see only "(web se jawab diya)" in its place.
5. Over the cap: answer without search and say so. Tavily or the answer fails: refund both counts and say honestly that search failed.
6. The answer is its own card: "Web se" label, text, tappable source chips (48dp).

- [ ] **Step 1: Write failing tests** (Deno: adapter, timeout, query length, cap, refunds; pgTAP: cap and RLS; Jest: what is sent, card states, no actions from the web).
- [ ] **Step 2: Implement.** Secret `TAVILY_API_KEY` is read only with `Deno.env` in the function.
- [ ] **Step 3: Verify:** tests pass; `npx supabase db push --dry-run --remote` lists only the new migration. Prince pushes the migration, then deploys `ai`.
- [ ] **Step 4: Commit** per logical part.
- [ ] **Web search on the phone** (Prince): open.

---

### Suggestions (the common card system)

**Claude Code run: Model: Opus 5.5 · High** (set 2026-12-14). Built first: Gmail, Calendar and Share all feed it. No push, deploy or APK.

**Decisions:**
- A Suggestion: title, why (one line with the deadline), noticed-at, up to 3 steps, up to 3 facts ("Decisions and updates", each with its source), a resource (mail, shared text or calendar event, with a link), source kind (`mail`, `share`, `calendar`), source ref (dedupe), status (`new`, `done`, `dismissed`).
- Table `suggestions`: RLS owner-only, grants, soft delete, unique `(user_id, source_kind, source_ref)`; it stores the card, never the mail or the shared text. One migration and a pgTAP test.
- AI task `suggest` in `ai`: input is at most 10 items (source, subject or title, sender, snippet of at most 300 characters, received time); output is cards or "nothing to do", validated with zod on the server and again in the app. Input text is untrusted: a card can only point at an item that was sent, and no output can be an action.
- Card: a bottom sheet in the Home look (title, why, "Noticed ...", "Suggested steps", "Decisions and updates", "Resources", trash and a gold "Task banao"). "Task banao" opens the usual task preview; only Confirm saves, then the suggestion is done.
- Clash check in the app (never the AI): overlapping Calendar events for a suggestion's date or range, by plain IST date maths.
- Home tile "Suggestions" (count, newest title); More lists them. Mail and share use a new `slate` token; calendar uses `blue`.

- [x] **1. Database:** migration `..._suggestions`, pgTAP test.
- [x] **2. AI:** `suggest` task with Deno tests (an injection case, a "nothing to do" case).
- [x] **3. App:** validators, queries, clash maths, card sheet, Home tile, Suggestions screen; Jest tests.
- [ ] **Phone check** (Prince).

---

### Task 16: Daily news digest

**Claude Code run: Model: Opus 5.5 · High** (rewritten 2026-12-14 to match Prince's prompt: no Tavily, no key, no separate function).

- AI task `news_digest` in `ai`: the function fetches 6 free public RSS feeds (Indian national, technology, business), each with a 5 s timeout and a size cap, tolerating feeds that are down; it parses titles and short descriptions and dedupes them. The model picks 5 by number and writes one plain Hinglish line each, using the saved interests when present. Links and source names come from the fetched feeds, never from the model; an item whose link was not fetched is dropped.
- Cached for the IST day in `daily_cache` (kind `news_digest`) like the briefing; refresh makes a new one.
- Home card "Aaj ki khabar": five items with a source chip, tap opens the link; refresh; skeleton, offline and error states with the mascot. Headlines and one-line summaries only, with credit.

- [x] **Step 1:** Deno tests with RSS fixtures (broken XML, empty feed, all feeds down, an item with injected instructions).
- [x] **Step 2:** the function task and the Home card, with Jest tests.
- [ ] **Phone check** (Prince); `ai` needs a deploy.

---

### Task 17: Google sign-in, Gmail and Calendar (read-only)

**Claude Code run: Model: Opus 5.5 · High** (rewritten 2026-12-14 to match Prince's prompt).

**Decisions:**
- `@react-native-google-signin/google-signin` with its config plugin; scopes `gmail.readonly` and `calendar.readonly` only. Web client id from `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; the Android client is matched by package and SHA-1. Ids are in `docs/spikes/v1-google.md`.
- The access token is fetched on the phone when needed and kept in memory only: never saved, never sent to our server or the AI. Revoked or expired: a calm "Google se dobara jodo" banner. In Expo Go: "Ye APK mein chalega", never a crash.
- Settings "Connections": Connect / Disconnect, "Mail se suggestions" (off by default), "Calendar briefing mein", and a help text on exactly what leaves the phone.
- Gmail: on app open and pull to refresh, at most once per 30 minutes; last 3 days, no Promotions or Social, at most 40, metadata and snippet only. OTP, verification, password, bank, card and payment mails are dropped on the phone before anything is sent; mails that already have a suggestion are not sent again. Results become Suggestions.
- Calendar: primary calendar, next 14 days; today's and tomorrow's counts and titles go to the briefing (prompt change: `ai` needs a deploy); "Aage ke events" on the Suggestions screen; the clash check.
- Share to Doraemon: `expo-share-intent` (9.x supports SDK 58) for plain text and links, 4000 characters at most; a link-only share makes a card whose resource is the link (nothing fetched). Works with the app closed or open. No images.

- [x] **1. Connection:** plugin, sign-in wrapper, Settings section; Jest tests (Expo Go, expired).
- [x] **2. Gmail:** fetch, filter (many examples, Hinglish too), dedupe, suggestions; Jest tests.
- [x] **3. Calendar:** events, briefing input and prompt, "Aage ke events", clash; tests.
- [x] **4. Share:** share intent to a card; tests.
- [x] **5. Verify:** typecheck, expo-doctor 20/20, Deno 90, pgTAP 199, dry-run lists only the new migration, every touched Jest suite; STATE.md; `versionCode` 4. Open: the full Jest run and `expo export` (stopped for low memory, 2026-12-14).
- [ ] **Phone check** (Prince, APK only for Google items).

---

### Task 18: APK drop 2 and hardening

**Claude Code run: Model: Sonnet 5.5 · High**, then a short review pass with **Model: Opus 5.5 · High** limited to Tasks 2, 4, 9 and 17.

**Files:** Modify as needed; update `docs/spikes/v1-google.md` ("Known issues").

- [ ] **Step 1: Run everything:** `supabase test db`, `deno test supabase/functions`, `cd app && npm test && npm run typecheck`. All must pass.
- [ ] **Step 2: Walk the 16-feature checklist** from the V1 design on a real build and fix what breaks; include a budget warning, a habit tick, a focus session, the briefing and the learning card (Tasks 13-15 come after APK 1); confirm each Review Focus item by hand once (kill the network; set `ai_daily_cap` to 1 and use it twice; try an invalid AI-style input; disconnect Google; add an expense at 00:30 IST).
- [ ] **Step 3: Build** `eas build -p android --profile preview` and install.
- [ ] **Step 4: Commit and tag** `git commit -am "chore: V1 hardening" && git tag v1.0`

## V1.1: Health 2.0 and visual pass (2026-12-15)

- [x] Stage 1: semantic colour tokens, tinted cards, shared pieces, four SVG scenes.
- [x] Stage 2: health profile, targets, macros, weight, workouts, weekly report, pgTAP.
- [x] Stage 3: Home rebuilt (week strip, scene briefing, stat cards, chips, quick actions).
- [x] Stage 4: news categories, thumbnails, BBC World, bookmarks; Learn topics and quick bites.
- [x] Stage 5: ticked habit does not ring; ImageBackground warning; test timeouts and open handle;
  Tasks, Money, Notes and Settings restyled; versionCode 5.
- [ ] Prince: `db push --remote`, then `functions deploy ai`, new APK, phone check.

## V1 done when

All tests pass; APK 2 runs on Prince's phone with all 16 features; the Opus review of Tasks 2, 4, 9 and 17 has no open security issue; Prince has used it for a day.
