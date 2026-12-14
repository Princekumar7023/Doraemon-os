# Doraemon: the app as it is now (2026-12-15)

Paths are under `app/` unless they start with `supabase/`, `scripts/` or `docs/`; `@/` is `app/src/`.

## Routes (`app/app/`)

- `_layout.tsx`: the gesture root (swipes need it), providers (query client, auth, fonts, theme),
  `ReminderSync`, `BudgetSync`, `TrashSync`, `FocusSync`, `GoogleSync`, `LaunchGate`, the signed-in /
  signed-out guard, and `ShareSync` (signed in only).
- `(auth)/sign-in.tsx`: email and password, no signup.
- `(tabs)/`: `index` (Home), `tasks`, `money`, `assistant`, `more`.
- `more/`: `notes`, `health`, `habits`, `focus`, `learn`, `news`, `suggestions`, `settings`, and
  Health's own `calories`, `nutrition`, `water`, `workout`, `weight`, `health-reports`,
  `health-profile`. Listed in `@/lib/more-screens.ts` (`MORE_SCREENS` shown in More,
  `HEALTH_SCREENS` reached from Health). `notes` hides the stack's header and draws `ScreenHeader`.

## Feature folders (`src/features/`)

- `home`: `HomeScreen` (header with search and bell, week strip, briefing, three stat cards, four
  link chips, the tasks card, next bill, news, learning card, quick actions; quick capture; pull to
  refresh, which also checks mail), `HomeHeader`, `TasksCard`, `StatRow`, `LinkChips`, `BillChip`,
  `QuickActions`, `parts`, `charts`, `TileEnter`, `logic`. `/tasks?new=1[&day=]` and `/money?add=1`
  open a blank form.
- `suggestions`: cards from a mail, a share or Calendar. `SuggestionsScreen` (More), `SuggestionSheet`
  (title, why, "Noticed ...", steps, "Decisions and updates", resource, a clash list, the bin and
  "Task banao", which opens the Assistant's `ActionPreview`; Confirm saves the task, then the card is
  done), `queries` (`makeSuggestions` calls `suggest` and upserts; `findSuggestion`, `knownRefs`),
  `validators` (zod), `logic` (IST clash maths, `taskFrom`: due 09:00 IST on the deadline),
  `sharedText` (a shared text, in memory only), `parts` (source tiles: slate mail/share, blue calendar).
- `google`: read-only Gmail and Calendar from the phone. `native` (the library, or null in Expo Go),
  `connection` (state, connect, restore, disconnect; the access token only in memory; a second 401
  or a 403 is "expired"), `prefs` (on the phone: mail off, calendar on), `ConnectionsSection`
  (Settings), `GoogleSync` (restore and `checkMail` on open and return), `gmail` (3 days, no
  Promotions or Social, 40 at most, metadata and snippet; `mailFilter` drops OTP, password, bank,
  card and payment mail first; seen ids on the phone; once per 30 minutes), `calendar` (primary,
  14 days; briefing counts and titles; `useUpcomingEvents`), `UpcomingEvents`, `GoogleBanner`.
- `news`: `NewsCard` ("Aaj ki khabar", Home and More > News), `NewsScreen` (tabs by category and
  Saved), `StoryCard`, `bookmarks` (on the phone), `queries` (`news_digest`, cached in
  `daily_cache`), `validators` (a digest without `feed`, `image` or `category` still reads).
- `share`: `ShareSync` (`expo-share-intent`, text and links only: "Soch raha hoon...", then the
  card; a plain card when the AI sees nothing), `logic` (4000 characters, a link alone keeps the link).
- `daily`: `BriefingCard`, `LearnCard`, `LearnScreen` (today's card, five topics, recent and saved),
  `TopicArt`, `topics`, `savedCards` (on the phone), `parts` (shimmer, could-not-load), `queries`,
  `cache` (`getOrCreateDaily` over `daily_cache`; a topic's card is kind `learning_card:<topic>`),
  `logic` (the AI's input), `learn`, `validators`.
- `tasks`: `TaskList` (search over title and notes; "⋮" holds Recently Deleted), `TaskForm` (notes,
  repeat, style), both inside the Tasks tab; `queries` (`tickPatch`: a repeating task moves to its
  next date instead of being done), `logic`. Adding is the footer button; the "+" is quick capture.
- `money`: `MoneyScreen`, `AddByText` (AI text to preview), `EntryEditor` (preview, hand add, edit)
  with `EntryExtras` (account, tags, split), `EntryRow`, `TagFilter`, `MonthSwitcher`,
  `SpendSummary`, `CategoriesTab` (with `CategoryTrend`), `TrendsTab`, `TopExpenses`,
  `SpendCalendar`, `MerchantsTab`, `Donut`, `categoryIcons`, `queries`, `logic`, `split`, `tags`,
  `insights` (merchants, trends, heatmap sums), `validators`.
- `accounts`: `AccountsTab`, `AccountForm`, `logic` (balances), `queries`, `lastAccount` (kept on the
  phone).
- `bills`: `BillsTab`, `BillForm`, `PayBill` (the preview), `logic` (dates, statuses, reminder
  times), `queries` (`usePayBill` calls `pay_bill`).
- `budgets`: see Money below.
- `notes`: `NotesScreen` (header "⋮", search, one strip of folder chips with a "+", the sort as a
  caption, cards), `NoteCard` (swipe left deletes with "Undo" for 5 s; a long press or a screen
  reader action gives Lock/Unlock, Move to folder, Delete), `NoteMenus` (the sheets), `NoteEditor`
  (reminder, lock, folder chips), `NoteSheet`, `FolderPicker`, `FolderNameSheet` (the only way a
  folder is made), `QuickCapture` (the "+" on Home and Notes), `lock` (`expo-local-authentication`;
  app-level only, not encryption; a locked note's text is never shown in lists, Home, search or
  notifications, and the AI is never given notes). The sort is remembered on the phone.
- `trash`: `TrashScreen` (Recently Deleted for notes and tasks; a row has restore and a "⋮" with
  "Delete forever"), `TrashSync` (on sign-in, removes rows deleted over 30 days ago with
  `purge_deleted`).
- `habits`: `HabitsScreen`, `HabitDetail` (in place; back closes it), `HabitForm`, `logic` (streaks
  by IST day), `motivation` (the line bank and its picker), `useTicking` (tick, haptic, once-a-day
  burst), `Celebration`, `parts`, `icons` (the twelve), `queries`.
- `focus`: `FocusScreen`, `useTimer`, `logic` (time from instants), `store` (timer and unsaved
  sessions in AsyncStorage), `queries`, `FocusSync`.
- `health`: `HealthScreen` (hub), `CaloriesScreen`, `NutritionScreen`, `WaterScreen`, `WeightScreen`,
  `WorkoutScreen`, `ReportsScreen`, `ProfileScreen` and `ProfileForm`, `MealEntry`, `MealPreview`,
  `EditEntry`, `CustomWater`, `meal` (parse, draft items, macros, save shape), `stats`, `tips` (rules,
  no AI), `body-queries` (profile, weight, workouts), `foods` and `foodTable` (generated by
  `scripts/food-table/`), `validators`. The sums are in `lib/nutrition.ts`.
- `assistant`: `AssistantScreen`, `ActionPreview`, `MealProposal`, `WebAnswerCard`, `Orb`,
  `actions`, `context`, `commands` (note and new chat, no AI), `web` (live questions).
- `notifications`: `ReminderSync`, `schedule`, `permissions`, `prefs`, `SettingsScreen` (the
  Settings route: goals, reminders, sign out).
- `settings`: `GoalsForm` (water and calorie goals). `launch`: `LaunchGate`, `LaunchScreen`, `splash`.

## Libraries (`src/lib/`)

- `dates`: `todayIST`, `istClock`, `istDayRange`, `formatINR` (paise only when there are some).
- `useToday`: `useToday()`, `useClock(read)`. `picker`: date/time picker digits are always IST.
- `ai`: `callAi(task, input, validate)`, `AiError` subclasses with Hinglish messages, 60 s timeout.
- `errors`: `failureKind`, `failureText` (only a request with no answer is "no internet").
- `repeat`: repeat rules and their IST date arithmetic (a month end clamps and returns to the
  chosen day). `more-screens`.
- `nutrition`: BMI, BMR (Mifflin-St Jeor), targets and floors; under 18 no deficit.
- `saved`: a short checked list on the phone (news bookmarks, saved cards).
- `privacy`: hide amounts (`useAmounts`, `maskAmounts`), kept on the phone, hidden until read.
- `supabase`, `secure-storage` (chunked), `auth` (`useAuth`; sign-out is local and clears the query
  cache), `queryClient` (retry 1, stale 30 s, mutations `networkMode: 'always'`), `categories`.

## Data flow

- TanStack Query over `supabase.from(...)`; query keys are the table names.
- New rows get their id on the phone (money, notes, health, goal, Assistant saves) and are
  upserted, so a retry cannot duplicate. Deletes are soft (`deleted_at`).
- Transactions and habit days are read page by page (all of them); notes are capped at the newest
  1000.
- Unticking a habit soft-deletes its day; ticking again revives the same `(habit_id, day)` row.

## Shared UI (`src/components/ui/`)

`Screen` page and title; `AppText` all text (variant, tone); `Button` (`primary` gold, `ghost`) and
`Fab`; `IconButton`; `Press` other tappables; `Input`; `Chip`; `Row` list line; `ToggleRow` switch
line; `Tile` category block; `Panel` the same block with nothing to press; `Badge` a word on a line;
`ProgressBar`; `TintedCard`, `StatCard`, `SectionHeader`, `ProgressRing`, `Donut`, `MacroBar`,
`WeekStrip`, `Scenes` (four SVG scenes); `BigNumber` counting total; `EmptyState`; `Banner` and
`Toast` (may carry an action, such as "Undo"); `ChipRow` the one sideways strip; `ActionSheet` the
"⋮" and long-press choices; `ScreenHeader` back, title and one control; `Skeleton`; `Enter`/`useEntering` list stagger; `Glow` gold glow; `Mascot` robot (renders
nothing if the picture is missing); `TabBar`; `icons.ts` (Phosphor only); `launching.ts` context.

## Theme and contrast (`src/theme/`)

- `theme.ts`: every colour, space, radius, size, type, motion value. Dark only. No hex elsewhere.
- `contrast.ts`: `CONTRAST_PAIRS`; add new pairs here. `__tests__/theme.test.ts` enforces them.
- `fonts.tsx` (Rozha One, Hind), `dayPart.ts` (subah/dopahar/shaam/raat), `useMotion.ts`.
- `color.danger` is for over budget only. Styling uses `StyleSheet`, not Tailwind classes.
  Rules: `docs/design/ui-style-guide.md`.

## Money and budgets

- Money tab: month switcher, spend ring (share of budget, safe to spend per day), hide amounts,
  tabs Transactions (tag filter and tag totals), Categories (donut; per category a ring, a six-month
  line and "Up/Down vs last month"), Trends (six months, top 3, spend calendar), Merchants, Bills,
  Accounts. Bills and Accounts show no month switcher or ring.
- A transaction may have an `account_id` (none counts under the default "Cash"), up to 5 `tags`
  (lower case, no "#") and `splits` (2 to 5 parts adding up to the amount; `category` is the biggest
  part's). Category totals, budgets, donut, tips and the briefing count parts (`partsOf`).
- Balance = opening + income - expenses, all time. A removed account's entries count under Cash.
  No transfers.
- Bills: `due_on` is the next unpaid date, `first_due_on` the anchor (31st: month end, then the 31st
  again). "Mark as paid" saves only on Confirm, through `pay_bill` (expense and next date together,
  once); a non-repeating bill is archived. Home's money card shows the next bill. No AI.
- "vs last month" compares a running month with the same days of the last one.
- Categories are fixed in `lib/categories.ts` and by database checks: change both together.
- `BudgetsScreen` ("Budget aur bachat") is not a route; `MoneyScreen` shows it in place.
- `budgets/`: `logic` (all sums, in paise), `queries` (budgets), `goal` (one savings goal),
  `tips` (AI suggestions, only on tap), `alerts` + `BudgetSync` (80% and 100%, once per category,
  threshold and month, remembered on the phone), `BudgetList`, `BudgetForm`, `GoalSection`,
  `GoalForm`, `TipsSection`, `TipPreview` (a suggested limit saves only after Confirm).
- A budget category is an expense category or `Overall`.

## Database (`supabase/migrations/`)

Tables: `user_settings` (goals, briefing_time, interests, ai_daily_cap, reminder switches),
`tasks`, `transactions`, `budgets`, `savings_goals`, `notes`, `note_folders`, `water_logs`,
`meal_logs`, `health_profiles`, `weight_logs`, `workout_logs`, `habits`, `habit_logs`, `focus_sessions`, `accounts`, `bills`, `suggestions`, `daily_cache`, `ai_usage_daily`, `search_usage_monthly`,
`news_digests`.
Not used by the app yet: `news_digests`.

| Migration | Adds |
| --- | --- |
| `20261212000001_v1_schema` | all tables, RLS, new-user trigger, AI quota functions |
| `20261212000002_health_soft_delete` | `deleted_at` on water and meal logs |
| `20261212000003_client_grants` | grants to `authenticated` |
| `20261212000004_updated_at_on_edits` | `updated_at` and triggers on editable tables |
| `20261212000005_meal_items` | `meal_logs.items`; a trigger clears it if only calories change |
| `20261213000001_reminder_settings` | four reminder switches |
| `20261213000002_budgets_goal` | budget soft delete and `Overall`, goal date, one live goal |
| `20261214000001_search_quota` | monthly web search count and its two functions (900 for the app) |
| `20261214000002_notes_folders_trash` | note lock and reminder, `note_folders`, folder, delete-forever and purge functions |
| `20261214000003_task_repeat` | task repeat rule, anchor and reminder style |
| `20261214000004_habits` | habit icon and reminder time; soft delete on habits and their days |
| `20261214000005_focus_sessions` | soft delete on focus sessions |
| `20261214000006_accounts_tags_splits` | `accounts` (a default Cash for every user), `account_id`, `tags` and `splits` on transactions |
| `20261214000007_bills` | `bills` and `pay_bill` |
| `20261214000008_suggestions` | `suggestions` (one card per source item; never the mail or shared text) |

| `20261215000001_health_profile_logs` | `health_profiles`, `weight_logs`, `workout_logs`; macros on `meal_logs` |

`20261215000001` is **not pushed yet** (2026-12-15), and `20261214000008` may not be either: check
with `db push --dry-run`. Push before running or building this app, then deploy `ai` (macros, news
categories and pictures). The installed app keeps working after both.

- `anon` has no access. A new table needs RLS, policies and its own `grant` (none is automatic).
  `user_settings` updates are granted column by column. `ai_usage_daily`, `search_usage_monthly` and
  `news_digests` are read only for users; `news_digests` has no `service_role` grant yet.
- pgTAP tests in `supabase/tests/` (`00_rls_guard` fails on a table without RLS, policy or grant).
- Accounts are made with `scripts/create-user.mjs`.

## AI function (`supabase/functions/ai/`, adapters in `_shared/groq.ts` and `_shared/tavily.ts`)

| Task | App caller | Validator |
| --- | --- | --- |
| `parse_expenses` | `money/AddByText` | `validateParsedEntries` |
| `estimate_meal` (temperature 0) | `health/MealEntry`, `assistant/MealProposal` | `parseMeal` |
| `assistant` | `AssistantScreen` | `parseAssistantReply` |
| `saving_tips` | `budgets/tips` | `validateTips` |
| `briefing` | `daily/queries` | `validateBriefing` |
| `learning_card` (asked again if a title repeats) | `daily/learn` | `validateLearningCard` |
| `web_search` (temperature 0) | `AssistantScreen` | `parseWebAnswer` |
| `mail_digest` | none (prompt only, unused) | none |
| `suggest` | `suggestions/queries` (Gmail, Share) | `validateCards` (server: `suggest.ts`) |
| `news_digest` | `news/queries` | `validateNews` (server: `news.ts`) |

- Prompts are server-side (`prompts.ts`); `tips.ts` builds the tip text and comparisons itself.
- Models `openai/gpt-oss-120b`, then `-20b`. Input cap 20,000 characters. Daily cap per user
  (`consume_ai_quota`), refunded on failure. Errors: 401, 400, 405, 429, 503.
- Assistant actions: `create_task`, `create_expense`, `create_note`, `log_water` (max 2000 ml),
  `log_meal`; at most 5. It sees tasks, money, water and meals (never notes), 2000 characters, last
  10 messages. The chat is not stored. Meal calories come from the food table. "Note: ...", "note
  karo", "yaad rakhna" and a typed "new chat" are handled in the app, with no AI call.
- Web search: the `assistant` reply flags `live`; the app (unless the question is about the user's
  own data) calls `web_search` with only that message (200 characters) and the day. Tavily (secret
  `TAVILY_API_KEY`, 8 s), 900 a month; over that it answers without searching, and a failure refunds
  both counts. Web answers carry no actions and are never put back into the chat history.
- The briefing also gets unpaid bills due within 3 days (count and names) and how many are overdue,
  never amounts (this prompt change needs `ai` deployed).
- The briefing also gets habit counts (total, left today, best streak), never habit names; task
  titles that look like junk are left out of it.
- `suggest`: at most 10 items (snippet 300, a share 4000); the server keeps a card only for an item
  that was sent, one each, with the card's fields only, and sets each fact's source itself.
- `news_digest`: seven public RSS feeds (India, tech, business, and BBC World; 5 s, 512 KB each, a
  feed down is skipped); the model picks five by number, so links and source names always come from
  the feeds. `feed` carries up to eight headlines per category as written, with https pictures only. 503 `news_unavailable` when no feed
  answers (refunded). No separate `news-digest` function.
- The briefing also gets Calendar's today and tomorrow (counts and up to 5 titles), when connected
  and switched on (prompt change: `ai` needs a deploy).
- `zod` is a root dev dependency so `deno test` resolves `npm:zod@4`; Deno runs as `npx deno`.

## Notifications and reminders

- Local notifications only. `ReminderSync` watches the cached tasks, notes, bills, habits and settings and
  reconciles the pending ones; sign-out cancels all. Delivery is always `alarmClock`, exact-alarm
  permissions in `app.json`. Style "Alarm" uses channel `reminders-v2`; "Banner" differs only by
  channel (`reminders-quiet`: no sound or vibration), because the library has no quiet punctual
  delivery.
- IDs: task id or note id (60 and 30 soonest; `<id>@<date>` for each of the next seven of a
  repeating one; a date without a time fires 09:00 IST), `bill-<id>@<due date>` (09:00 IST on the
  reminder day, next three dates, 30 at most; follows the "Task reminders" switch), `habit-<id>` (daily; ticked before today's time it is replaced by `habit-<id>@<date>` for the next
  seven days, so it does not ring today), `focus-end`,
  `water-09`..`water-21` every 2 hours, `briefing` (daily at `briefing_time`, fixed text; a tap opens Home),
  `budget-<category>` (at once), `test-reminder`.
- Permission is asked once after sign-in, later only from Settings.

## Tests

- `__tests__/`: one or more files per feature. `motion.test.tsx` covers animated behaviour (motion is
  off elsewhere). `notes-layout.test.tsx` holds the flex rules of the Notes screen (Jest lays
  nothing out) and draws the real swipe; other tests mock `ReanimatedSwipeable`. `test-utils/`: in-memory fakes `fake-{tasks,transactions,notes,habit}-table(s)`,
  `fake-{health,money}-tables`, `fake-daily-db`, `fake-assistant-db` (they enforce database constraints; a hard delete
  throws), `errors` (network and denied errors), `glows` (count glows), `png`.
- `__mocks__/`: `expo-notifications`, `expo-secure-store`, `expo-local-authentication`, CSS. `jest.setup.js` mocks AsyncStorage,
  Reanimated and Worklets. `jest.transformer.js` applies the React Compiler to `app/` and `src/`.
  Deno tests sit beside the function code.

## Builds and config

- `eas.json` has one profile, `preview` (internal APK); Supabase values and
  `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` come from the EAS environment. `app.json` holds `versionCode`
  (5): raise it for each new APK. Plugins include Google sign-in (an `iosUrlScheme` only because the
  plugin requires one) and `expo-share-intent` (`text/*`, iOS off).

## Known quirks

- `app/scripts/patch-css-interop.js` runs after install: it stops NativeWind's library reading
  React Native's deprecated `ImageBackground`.
- Known test-only warning: the full Jest run may end with "A worker process has failed to exit
  gracefully". All tests pass; a timer is left by some test file not yet found (2026-12-15).
- Full Jest run: use `--maxWorkers=4` (2 on low memory); several screen tests also set a 30 s timeout.
- A `ScrollView` shrinks by default: a sideways strip above a list is cut in half. Use `ChipRow`
  (a test refuses any other `horizontal`).
- The real swipeable under Jest needs `GestureHandlerRootView` and listeners patched onto
  Reanimated's mock shared values (see `notes-layout.test.tsx`).
- Development builds and Expo Go draw a floating gear: the Assistant header leaves room for it.
- `npm run lint` is declared but ESLint is not installed or configured.
- Google sign-in and sharing are native: they need the new APK; Expo Go says "Ye APK mein chalega"
  and sharing is simply off there.
- `expo-local-authentication` is native: the lock needs a new APK.
- Before any Play Store release: remove `USE_EXACT_ALARM` (see Task 12 in the plan).
