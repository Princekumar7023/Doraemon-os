# Doraemon — Roadmap of Implementation Plans

**Spec:** `docs/superpowers/specs/2026-12-11-nexus-life-os-design.md` (approved by Prince, 2026-12-11)

The spec covers several independent subsystems, so v1 is delivered as ten plans, each producing working, testable software on its own. Only Plan 01 is written in full detail now; each later plan is written (with `superpowers:writing-plans`) when the previous one ships, so it argues from the real code that exists then.

## Versions: V1 → V2 → V3 (decided 2026-12-12)

- **V1 — daily-use app, about 3-4 days.** 16 features, Groq only, two APK drops. Spec: `docs/superpowers/specs/2026-12-12-doraemon-v1-design.md`. Plan: `docs/superpowers/plans/2026-12-12-doraemon-v1-plan.md` (18 tasks). Built first; Prince starts using it from APK 1.
- **V2 — this roadmap (Plans 01-10).** Built on top of V1's data and code (not a rewrite). Plan 01 (Foundation) adds CI, backups, app lock, the AI gateway with the model router and Gemini, and the SMS and Google spikes; where V1 already did something (auth shell, schema basics, EAS profiles, Google sign-in), the Plan 01 author reconciles with the real code when Plan 01 starts instead of recreating it.
- **V3 — the original NEXUS LIFE OS PRD**, whatever remains after V2.

Order: V1 plan → (Prince uses V1) → re-read Plan 01 against the V1 code → V2 plans in order.

## Prerequisites (Prince creates these, all free)

- GitHub account with a **private** repo (needed for the nightly backup workflow in Plan 01).
- Supabase project (free tier) — note project URL, anon key, DB connection string.
- Groq API key (console.groq.com) and Gemini API key (Google AI Studio).
- Expo account (for EAS builds).
- Google Cloud project (for Gmail/Calendar OAuth; used by the Plan 01 spike and Plans 02 and 05).
- A real Android phone for testing. Prince tells the builder the phone model and Android version.
- About ten real bank/UPI SMS examples with names, account numbers and balances redacted (needed by Plan 03).

## Plans, in build order

Each plan is run in Claude Code with the model and effort shown. Opus is used where mistakes are costly (security, native code, AI tool execution); Sonnet where the work is UI and straightforward CRUD. Every plan ends with an independent review pass (**Opus 5.5 · High**) before the next plan starts.

| # | Plan (spec slice) | Claude Code run | Gate before next plan |
|---|---|---|---|
| 01 | Foundation: repo, auth, schema + RLS, app shell, app lock, AI gateway with model router, backups, APK build, SMS and Google OAuth spikes (slice 0) | **Opus 5.5 · High** | APK installs on Prince's phone; spike reports written |
| 02 | Tasks and Calendar: tasks (incl. templates 2, bulk 5, history 6, Kanban 3, time blocking 4, Pomodoro), calendar (Google two-way sync 7, conflicts 8, time zones 9), reminders, Inbox quick capture (slice 1) | **Sonnet 5.5 · High** | Prince runs his day from it for a few days |
| 03 | Finance: base + emergency fund 13, CSV 14, comparisons 15, lending 10, debt/EMI 11, subscriptions 12; three capture layers (SMS, screenshot/PDF, day-end text/voice), dedupe (slice 2) | **Opus 5.5 · High** | Real expenses captured for a week |
| 04 | Assistant: chat, tool calling with confirmation, natural-language task/expense entry, voice dictation, AI memory UI, saving and spending suggestions (slice 3) | **Opus 5.5 · High** | Assistant creates a task and an expense end to end |
| 05 | Briefing, News, Mail, fixed automations, notification centre 49, smart reminders 33, weekly summary (slice 4) | **Sonnet 5.5 · High** | Morning briefing arrives as a push |
| 06 | Health: calories (text, voice, meal photo), water, reminders (slice 5) | **Sonnet 5.5 · Medium** | — |
| 07 | Second Brain, Projects (templates 18, archive/history 19), semantic + universal search, PDF Q&A 25, document manager 44, digital assets 47 (slice 6) | **Sonnet 5.5 · High** | — |
| 08 | Growth and Learning: habits, goals, daily learning card, skill/reading 28, review/achievements 29, study planner 26, exam planner 27 (slice 7) | **Sonnet 5.5 · Medium** | — |
| 09 | Analytics 37, security centre 38, backup centre 39, export/deletion 40 (slice 8) | **Sonnet 5.5 · High** | — |
| 10 | Remaining polish, cross-module QA, performance pass (slice 9) | **Sonnet 5.5 · Medium**, then **Opus 5.5 · High** review | v1 done |

"Must work for him to drop sticky notes" = Plans 01-05.

## Spec coverage map

Every item in spec section 5.1 and 5.2 is owned by exactly one plan above (numbers refer to the spec's added-feature list). Items in spec section 5.3 ("Later") are in no plan.

## Rules that apply to every plan

- Every user-owned table has `user_id`, RLS, and is covered by the RLS guard test from Plan 01 (a new table without RLS fails the build).
- No finance, mail, health-log text or document/credential content is ever sent to Gemini (enforced by the sensitivity policy from Plan 01).
- Every AI action follows read → suggest → prepare (preview) → execute-after-confirmation.
- Non-AI modules must keep working when every AI provider is down.

## Tooling and handoff

- **One platform: Claude Code (Claude Pro)** for Plans 01-04, run with `superpowers:executing-plans`, one task at a time. Model and effort are tagged on each task.
- Antigravity (Gemini student plan) and Codex (ChatGPT Go) are optional later. Consider them only for UI-only plans (06, 08, 10) if Claude's limit runs short, and only after a one-task trial. A plan is always finished by the tool that started it.
- State lives in the repo, not in any chat: the plan file's checkboxes (`- [x]` when done), git history, `AGENTS.md` (rules for any tool) and CI. Any tool that takes over runs `git pull`, reads `AGENTS.md`, the spec and the active plan, finds the first unticked task, and pushes when done.
- Never two tools editing at the same time. Merge a plan's branch only when CI is green and Prince has checked the screens on his phone.
