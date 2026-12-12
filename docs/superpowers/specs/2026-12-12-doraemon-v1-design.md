# Doraemon V1 — Design (quick daily-use version)

Status: scope approved by Prince in conversation on 2026-12-12 ("list final hai"); this document writes it down.
Date: 2026-12-12
Legend: **[Prince]** = Prince said or chose it. **[My call]** = proposed by the designer; Prince can overrule.

## 1. Versions

- **V1 (this document):** ready for daily use in about 3-4 days, about 30-40% of the features, only the useful ones. **[Prince]** Prince starts using it as soon as the first APK works, then gets updates.
- **V2:** the plan already written: `docs/superpowers/specs/2026-12-11-nexus-life-os-design.md` and the plans under `docs/superpowers/plans/` (Foundation first). V2 is built on top of V1, not instead of it. **[Prince]**
- **V3:** the original full PRD (NEXUS LIFE OS) after V2. **[Prince]**

V1 must therefore not be throwaway: same stack, same repo, same rules (`user_id` + RLS on every user table), table names chosen so V2 migrations extend them. **[My call]**

## 2. Intent

One Android app Prince opens every day instead of sticky notes and scattered AI chats: tasks, money, notes, health logging, a daily briefing with news, mail and meetings, and an assistant that helps him log things by typing or speaking. For his own use only (maybe 1-2 friends later). **[Prince]**

## 3. The 16 features in V1 **[Prince]**

1. **Tasks:** due date, priority, reminder, done/undone, Today filter.
2. **Expenses and income:** type or speak (phone keyboard mic), AI splits it into entries, Prince previews and confirms; day and month totals.
3. **Notes and quick capture:** create/edit/delete, folders, search.
4. **Water and calories:** one-tap water log; meal typed in, AI estimates calories (always labelled "estimate"); daily goals.
5. **Assistant chat:** knows his tasks, money and logs; can propose tasks, expenses, notes, water and meal logs, each shown as a preview that Prince confirms before anything is saved.
6. **Home screen:** today's tasks, today's spend, water and calories, today's meetings, briefing, learning card.
7. **Monthly budgets with limit warnings** per category.
8. **AI saving suggestions and a savings goal** with progress bar. Suggestions are labelled as suggestions.
9. **Habit tracker with streaks.**
10. **Daily "learn something new" card.**
11. **Focus timer** (25/5 Pomodoro), optionally linked to a task.
12. **Daily AI briefing:** today's tasks, yesterday's spend, water, meetings, top 3 priorities.
13. **Daily news digest:** 5-6 India and world items with source links, marked as AI summary.
14. **Gmail, read-only:** recent mail, "needs action" flag, short AI summary, and create-a-task-from-a-mail after confirmation. No sending.
15. **App notifications and reminders:** task reminders, a morning "your briefing is ready" notification, water reminders, budget-limit alerts.
16. **Google Calendar, read-only:** today's meetings on Home and in the briefing.

## 4. Not in V1 (go to V2/V3)

SMS or notification reading for automatic expenses, screenshot/PDF import, app lock, backups and CI, Gemini and the model router, calendar writing, analytics, project boards, projects, study planner, documents vault, offline sync, any sharing between users. **[Prince's scope, My call on the list]**

## 5. Constraints

- Android only; installed as a sideloaded APK from an EAS internal build; no Play Store. **[Prince, from earlier]**
- Everything free: Supabase free tier, Groq free tier, Expo/EAS free, Google APIs free. **[Prince, from earlier]**
- Stack: React Native + Expo, TypeScript, Expo Router, TanStack Query, NativeWind; Supabase Postgres, Auth, Edge Functions, RLS. **[Prince, from earlier; My call on dropping Zustand for V1]**
- Secrets (Groq key, service-role key) never in the app. Only the Supabase URL and anon key are. **[Prince's PRD rule]**
- AI never saves anything by itself: it only proposes; the app writes after Prince confirms. AI output is never shown as verified fact. **[PRD rule]**
- Online-first, no offline sync. **[Prince]**
- Public signup disabled; Prince's account is created by script. **[My call]**
- Defaults: INR, `Asia/Kolkata`, assistant replies in Hinglish, water goal 3000 ml, calorie goal 2000 kcal, briefing at 08:00, water reminders every 2 hours from 09:00 to 21:00. **[My call; all editable in settings]**
- App name Doraemon; original icon and art only (no character artwork). **[Prince's name; My call on art]**

## 6. How it is built (my calls)

- **AI:** one Edge Function `ai`, **Groq models only** (`openai/gpt-oss-120b`, fall back to `openai/gpt-oss-20b`; builder confirms they are on the free tier). All data (money, health, mail snippets) stays on Groq; Gemini is not used in V1. Per-user daily call cap (default 100). Clear error when the cap or provider is down; non-AI screens keep working.
- **Assistant actions:** the model returns `{ reply, actions[] }`; the client validates each action against a fixed list (create_task, create_expense, create_note, log_water, log_meal) and shows a preview card; a tap on Confirm performs a normal RLS-protected insert.
- **News:** one Edge Function `news-digest` reads a few free RSS feeds (India, World), has Groq summarise, and caches the result per day in a shared table so each day costs one call.
- **Google (Gmail and Calendar):** Google Sign-In on the device with read-only scopes `gmail.readonly` and `calendar.readonly`; API calls made from the phone with the access token; no Google tokens stored on our server in V1. Only sender, subject and snippet of mails go to Groq for summary; mail bodies are never stored. If Google sign-in expires, only the Mail and Calendar parts show "Reconnect Google"; the rest of the app is unaffected. Builder must check what Google does with unverified/testing apps and report it.
- **Notifications:** local scheduled notifications on the phone (`expo-notifications`); the briefing notification text is fixed, and the briefing itself is generated when the app opens. Android battery saving may delay them; documented in the test checklist.
- **Delivery in two drops:** APK 1 after features 1-6 and 15 (core); APK 2 with everything else. **[My call, so Prince can start early]**
- **Tool:** built with one coding tool, Claude Code, with model and effort tagged per task; Antigravity or Codex can take over at a task boundary using `AGENTS.md`.

## 7. Success

- Prince uses it daily within 3-4 days instead of sticky notes.
- He can log a day's expenses in under a minute.
- Nothing is saved from AI without his tap; the app still works when Groq is down.
- V2 can add its Foundation (CI, app lock, backups, gateway) on top without rewriting his data.

## 8. Left to the builder

Screen design (keep it simple and fast), exact RSS feeds (verify they work), exact free-tier Groq model availability, the Android notification details, and the detailed test list beyond what the plan pins.
