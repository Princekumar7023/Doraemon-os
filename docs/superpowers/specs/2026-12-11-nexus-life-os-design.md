# Doraemon — Design (v1)

App name: **Doraemon** **[Prince]**. "NEXUS LIFE OS" is the original product/PRD name and may still appear in background material. Doraemon is a trademarked character name: fine for private use; **rename before any public release**, and use original icon and UI art (no character artwork).

Status: draft for approval
Date: 2026-12-11
Owner: Prince (sole user at first; 1-2 friends later)
Source material: Master PRD "NEXUS LIFE OS" (11 modules + 12 extras), plus the conversation below.

Legend: **[Prince]** = Prince said or chose this. **[My call]** = proposed by the designer, not yet agreed; Prince can overrule any of these.

---

## 1. Intent and why

Prince wants one Android app that acts as a **personal assistant who knows everything about him** and keeps him "updated" and improving every day. In his words, he wants to stay current on **news (India and the world)**, know all his **tasks**, keep his **finance** in order with **saving suggestions**, **learn something new**, monitor **health (calories, water)**, stay **productive daily**, see **meetings** so he remembers them, **check mails**, and have an assistant that "helps at all times and upgrades me".

Pain today **[Prince]**:
- Tasks live on sticky notes.
- He cannot manage money.
- Projects and notes live scattered across Claude and ChatGPT chats.

So the product is **assistant-first**: the AI is the spine, and each module is a set of tools the assistant can read from and (with confirmation) write to.

Audience **[Prince]**: only him for now, maybe 1-2 friends. Not for sale, not public. Public release might be considered 3-6 months later, only if he wants.

## 2. Goals, non-goals, anti-goals

**Goals**
1. One place replaces: sticky notes, scattered AI chats for projects/notes, and ad-hoc money tracking. **[Prince, from his pain list]**
2. The assistant can answer "what's on today / how's my money / what did I decide about X" from real data across modules. **[Prince]**
3. Money gets logged with **almost no effort** (see Finance capture). **[Prince]**
4. All the modules he listed exist in v1; he does not want to wait for a v2. **[Prince]**
5. Success looks like (my proposal): he opens it every day, morning briefing becomes his start of day, and a day's expenses never go unlogged for more than a day. **[My call — confirm]**

**Non-goals (v1)**
- Selling it, Play Store release, ads, billing, marketing pages. **[Prince]**
- Sharing/collaboration between users (friends each get their own private account). **[My call]**
- iOS, web client, desktop. Android only. **[My call from PRD "Android-first"]**
- Offline-first sync engine. App is online-first. **[Prince: "app online bhi chalega"]**
- The "Later" list in section 5.

**Anti-goals (would make it a failure even if it technically works)** **[My call — confirm]**
- It loses or corrupts his data.
- The AI states made-up numbers or news as verified facts.
- It becomes one more app he stops opening because logging is tedious.
- AI deletes, spends or sends something without his confirmation.

## 3. Constraints

- Android only, installed by **sideloaded APK** (EAS internal build), not through Play Store. **[Prince: no Play Store need; My call: how]**
- One developer (Prince) using Claude Code; keep the system small enough to maintain.
- **Everything free: no paid services.** Gemini and Groq free tiers, Supabase free tier, free news sources. **[Prince]** Consequences: free AI quotas are small and change often, and Gemini's free tier lets Google use submitted content to improve its products. So the design must (a) route sensitive data away from Gemini (see AI routing in section 7) and (b) never depend on a single model or on generous quotas.
- Secrets (Gemini key, service credentials) must never ship in the app. All AI and privileged work goes through authenticated backend functions. **[PRD]**
- Multi-user safe from day one (Row Level Security on every user-owned table) so friends and a later public release need no rewrite. **[PRD + My call]**
- Gmail/Calendar access needs Google OAuth; builder must verify Google's current rules for refresh-token lifetime and unverified-app limits for personal use and plan around them.

## 4. Approaches considered

| | A. Full PRD as written | B. Every module, lean, assistant at the centre | C. Web app (PWA) first |
|---|---|---|---|
| Scope | 11 modules + 12 extras, deep | All 11 modules, practical depth, plus chosen extras | Same as B but web |
| Offline sync | Full engine | None (online-first) | None |
| Time to first usable | 5-8 months | 3-5 weeks | Fastest |
| Risk | Highest (sync engine, everything lands at once) | Low (module-by-module slices) | Loses SMS reading, widgets, reliable notifications |

**Chosen: B** **[Prince]**, with a set of A's features added back on top. Prince added all "sasta" (cheap) features and a chosen set of "medium" ones (section 5). A's expensive items (offline sync, Life Graph, automation builder, hands-free voice, custom AI workflows) are deferred.

## 5. Scope

### 5.1 In v1 — base (approach B)

**Command Center (Home)**: today view (priorities, tasks due, meetings, money snapshot, water/calories, habits), AI daily briefing, quick actions, fixed widget layout.

**Tasks**: create/edit/delete, subtasks and checklists, priority, categories/tags, start and due dates, recurring tasks, list / today / calendar views, search and filters, overdue handling, Pomodoro timer **[My call]**, task history.

**Calendar**: day/week/month/agenda, events and appointments, reminders, Google Calendar integration, task scheduling.

**Finance Hub**: income/expense, multiple accounts and wallets, transfers, categories/subcategories, monthly budgets and spending limits, savings goals, recurring transactions, reports and trends, transaction search. **Capture is the heart of this module** (section 6).

**Projects**: multiple projects, description, deadline, priority, tasks inside a project, progress %, project notes.

**Second Brain**: quick notes, markdown/rich text, folders, tags, bookmarks, images and attachments, full-text search, AI semantic search (pgvector), AI summarization.

**Growth & Learning**: habits and streaks, daily/weekly/monthly/long-term goals with milestones, a **daily "learn something new" card** chosen by the assistant from his goals and interests **[Prince asked to learn something new; My call on the card format]**.

**NEXUS AI**: conversational assistant, natural-language task and expense entry, **voice dictation into the chat box** (speech-to-text, not hands-free commands) **[My call: needed for "bol du" expenses]**, cross-module search, personal knowledge retrieval, daily briefing, weekly summary, saving and spending suggestions, task prioritisation, goal analysis, conversation history, user-visible and editable AI memory, tool calling with permission checks.

**News**: daily India + world digest inside the briefing, with source links, clearly marked as AI summary. Not in the PRD; **[Prince]**.

**Mail**: read-only Gmail: summaries of recent and important mail, flagging mail that needs action, turning approved items into tasks. No sending in v1. **[Prince asked to "check mails"; My call: read-only]**

**Health (basic)**: calorie logging by text, voice or meal photo (AI estimate, editable, labelled estimate), water tracker with reminders, daily targets. Not in the PRD as such; **[Prince]**. No medical advice.

**Automation (fixed, built-in)**: morning briefing push, evening "log your day + expenses" prompt, overdue nudges, subscription/bill reminders, water reminders. Each can be switched on/off. No user-built rule editor.

**Analytics**: daily/weekly/monthly dashboards, finance trends, habit consistency, task completion.

**Security**: sign-in (Supabase Auth), biometric lock and PIN, Row Level Security, secure on-device storage, encrypted transport, automatic managed cloud backups, confirmation for destructive actions.

**Extras kept from PRD**: A Universal Search, B Inbox / Quick Capture, G Health (basic, above).

### 5.2 Added back from A (Prince's picks; numbering from the options list)

Cheap ones (all): 2 task templates, 5 bulk task operations, 6 task history, 8 calendar conflict detection, 9 multi time-zone, 13 emergency-fund tracker, 14 CSV import/export, 15 monthly/yearly comparison and deeper trends, 18 project templates, 19 project archive and activity history, 28 skill tracker and reading list, 29 weekly self-review and achievement history, 37 custom date-range reports and progress timeline, 38 session management and security activity log, 40 in-app full data export and account deletion, 47 digital asset organizer (never plaintext passwords), 49 notification centre with snooze and filters.

Medium ones: 3 Kanban task view, 4 time blocking, 7 Google Calendar two-way sync, 10 lending/borrowing tracker, 11 debt/EMI repayment tracking, 12 subscription manager, 25 PDF/document Q&A (RAG), 26 study planner with syllabus/topic tracking, 27 exam preparation planner, 33 smart reminders (time-aware; place-aware only if cheap), 39 backup centre with restore points and manual backup, 44 document and credential manager with expiry reminders.

### 5.3 Later (explicitly not v1)

1 task dependencies, 16 project Kanban/timeline, 17 milestones and project dependencies, 20 project attachments/analytics, 21 backlinks and related notes, 22 note version history and recycle bin, 23 web clipping, 24 voice notes with transcription, 30 hands-free voice commands, 31 custom AI workflows, 32 AI custom reports, 34 automation builder, 35 AI-suggested workflows, 36 time-allocation insights, 41 extra-encrypted sensitive fields (beyond standard protection), 42 Life Graph, 43 Personal CRM, 45 travel planner, 46 deeper health (sleep, workouts, Health Connect), 48 import/migration centre, 50 customisation engine, 51 offline-first sync, 52 accessibility depth beyond platform defaults.

Design rule **[My call]**: keep the data model open enough that the "Later" items can be added without rewrites (stable IDs, soft deletes, an activity log table, links table between entities).

## 6. Finance capture (the most important design decision)

Because manual entry is what failed Prince before **[Prince]**, there are three capture layers feeding one transaction list:

1. **SMS auto-read** (preferred, Android, sideloaded build): on-device reads bank/UPI transaction SMS, extracts amount, direction, merchant, account tail, time. OTP and non-transaction messages are never stored or uploaded. Needs a custom native build (not Expo Go). If it doesn't work on a given phone, layers 2 and 3 still cover everything. **[Prince: "sms read kar paao to badhiya"]**
2. **Screenshot or PDF upload**: transaction screenshots or bank/card statement PDFs go to the AI, which extracts rows. **[Prince]**
3. **Say or type at day end**: "aaj 120 chai, 450 auto, 2000 Zomato" becomes separate entries. **[Prince]**

Rules **[My call]**:
- Everything from layers 2 and 3 shows a **preview and needs confirmation** before saving. Layer 1 entries are saved as "auto" and are reviewable/editable; categories are suggested by the AI.
- **Duplicate detection** across layers (same amount, time window, merchant → one transaction).
- Evening prompt reminds him to review auto-captured entries and add cash spending.
- Savings suggestions come from his real data and are labelled suggestions, never advice presented as fact.

## 7. Architecture (builder may refine)

- **App**: React Native + Expo (custom dev client / EAS), TypeScript, Expo Router, Zustand, TanStack Query, NativeWind. **[PRD stack, kept]**
- **Backend**: Supabase (Postgres, Auth, Storage, Edge Functions, Row Level Security, pgvector). **[PRD stack, kept]**
- **AI**: all model calls go through one backend **AI gateway** (Edge Functions) with a **model router**: per-task model choice, automatic fallback to another model on quota errors (429), response caching, per-user daily caps, and usage logging. Structured outputs for entry parsing, tool calling for actions, embeddings plus pgvector for search and document Q&A. **[PRD, extended by My call]**
- **Providers (both free tier) [Prince asked for both; routing is My call]**:
  - **Groq** (open models such as gpt-oss-120b, gpt-oss-20b, Qwen; Whisper for speech-to-text): the default for text work on **sensitive data**: chat and tool calling, expense and task parsing, categorisation, mail summaries, briefing text. Groq's docs say inference data is not retained by default and a zero-data-retention toggle is self-serve; builder must enable it. Groq lists no vision models, so it is text only.
  - **Gemini** (current Flash / Flash-Lite family): used where Groq cannot do the job, mainly **vision and long documents** (meal photos, anything that truly needs an image) and optionally non-sensitive summarisation such as the news digest. Free tier content may be used by Google, so **no finance, mail, health-log text or document/credential content goes to Gemini**. Prince may knowingly override this per feature.
  - **Screenshots and statement PDFs** (finance layer 2): extract text on-device or in the backend (on-device OCR, PDF text layer) and send only the extracted text to Groq, so bank images never leave the phone. Meal photos use Gemini vision after an explicit in-app notice.
  - **Embeddings**: a free embedding that runs inside Supabase (built-in Edge Function embedding model) is preferred so note text stays in our own backend; builder verifies availability and quality, with a Gemini embedding fallback only for non-sensitive content.
  - **Free-quota reality**: published free limits vary by model, are shown only inside each provider's console, and change without notice. One report says Groq's free cap may drop to about 100 requests per model per day from 14 Dec 2026 (not confirmed from Groq's own docs). Design for roughly 100 calls per model per day: one briefing per day, batched parsing, caching, short prompts, and spreading load across several models.
- **Online-first**: TanStack Query cache for fast reads; if offline, quick-capture entries (task, expense, water) are held as local drafts and sent when back online. This is a small queue, not a sync engine. **[My call]**
- **Distribution**: EAS internal build, installed by APK. **[My call]**
- **Notifications**: Expo Notifications for briefing, reminders, evening prompt.
- **Assistant language**: replies in Hinglish by default, switchable. **[My call]**

### AI action rules (from PRD, binding)
Read → Suggest → Prepare (preview) → Execute (only after the user confirms). Deleting data, changing financial records, sending anything, or any external action requires explicit confirmation. AI output is never presented as verified fact; news and mail summaries link to sources. Every AI tool call is authenticated and permission-checked on the backend and scoped to the calling user's rows. AI memory is visible, editable and deletable by the user.

### Data
This spec is self-sufficient; the original PRD is background only, and where the two differ this spec wins. Starting entity list (taken from the PRD, builder may restructure; entities that only serve "Later" items can wait): profiles, user_settings, workspaces, tasks, subtasks, task_dependencies, projects, project_members, milestones, events, reminders, calendar_connections, accounts, transactions, budgets, subscriptions, financial_goals, contacts, notes, folders, bookmarks, documents, document_versions, habits, habit_logs, goals, goal_milestones, subjects, syllabus_topics, learning_resources, voice_notes, ai_conversations, ai_messages, ai_memories, ai_embeddings, automations, automation_runs, notifications, attachments, audit_logs, backup_records, import_jobs. Plus tables needed for the added features (lending/debts, study planner/syllabus, exam plans, credentials/documents with expiry, meal and water logs, news digests, mail summaries, task templates, project templates). Every user-owned row carries `user_id` with RLS. Health, finance, documents/credentials and mail summaries are the sensitive set and get the strictest access rules; never store plaintext passwords or government ID numbers.

## 8. Suggested build order (vertical slices) **[My call; builder owns the final plan]**

0. Foundation: auth, schema + RLS, app shell and navigation, custom dev build, AI gateway function.
1. Tasks + Calendar + reminders (replaces sticky notes first).
2. Finance with all three capture layers.
3. Assistant chat with tools, memory, confirmation flow.
4. Daily briefing, news, mail.
5. Health (calories, water).
6. Second Brain, projects, document Q&A.
7. Growth and learning.
8. Analytics, security centre, backups and export.
9. Remaining extras (document manager, asset organizer, notification centre) and polish.

Each slice should be usable on its own before the next starts. Rough total: about 3-4 months of focused work; first genuinely useful version (slices 0-3) in about 4-6 weeks. These are estimates; the builder re-estimates.

## 9. Success criteria

- He can run his day (tasks, meetings, money, water/calories, news) from the app without opening sticky notes or AI chat apps for these.
- Expenses reach the app with at most a short daily review.
- The app stays useful when AI is down (all non-AI modules work).
- Nothing the AI touches changes without his confirmation; no AI key or admin credential exists in the APK.
- He can export and delete all his data.

## 10. Left to the builder

Screen design and visual style (to be decided with Prince during UI work), exact schema, bank-SMS parsing templates and heuristics, news source selection, exact model per task (validate against the live free limits shown in the Gemini AI Studio and Groq consoles), notification timing defaults, calorie estimation prompts and Indian-food handling, how place-aware reminders are done (or dropped), test strategy, and detailed task breakdown.

## 11. Calls made after the builder review

All **[My call]**; Prince can overrule any.

1. **Feasibility spike first.** Slice 0 includes two throwaway spikes before dependent slices start: (a) SMS reading on a real sideloaded Android build, including Android 13+ "restricted settings" (user must allow it manually in app info); (b) Google OAuth for Gmail read-only and Calendar for a personal app, including refresh-token lifetime. Finance slice and mail slice depend on these results.
2. **SMS behaviour.** Capture on SMS arrival where the OS allows, plus a catch-up scan of recent SMS every time the app opens. If SMS cannot be made reliable, finance ships with layers 2 and 3 and layer 1 follows later.
3. **Mail and Calendar can degrade.** If Google OAuth forces periodic re-login, the app shows a clear "reconnect Google" prompt instead of failing silently. Non-Google modules never depend on it.
4. **Order and priority.** Slice order in section 8 stands. "Must work for him to drop sticky notes" = slices 0-4 (foundation, tasks and calendar, finance capture, assistant, briefing/news/mail). Remaining items are all still in v1 but are built after those; if time or quality is at risk they slip last, never the core.
5. **Friends.** Invite-only signup (public signup disabled). Each friend has their own account and fully private data; Prince has no access to their data. Per-user daily AI caps. Friends join only after slices 0-4 are stable for Prince.
6. **Existing notes.** v1 includes simple import of notes from pasted text or markdown/text files. Parsing ChatGPT/Claude chat exports is not in v1.
7. **Defaults.** INR only, IST default time zone (multi-time-zone display from item 9), Android only.
8. **Backups.** Self-built nightly database export to private storage while on the free Supabase tier; restore points and backup centre (item 39) are built on top of it.
