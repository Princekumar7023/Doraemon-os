# Doraemon UI style guide

Near-black, matte, one warm gold accent. Every screen and the tab bar follow this.

The brand sheets in `docs/design/brand/` are still the reference for the type, the robot and the
voice. Their colours, the sunflower and the raised "key" button are replaced by what is written
here; where the two disagree, this guide wins. The robot mascot is `brand/robot-mascot.png`, and the
streak is 7 small dots, not petals.

Dark only in V1.

## Tokens

Every value lives in `app/src/theme/theme.ts`. Components never hold a hex or `rgb()` value.
Style with `StyleSheet` and these tokens, not Tailwind classes.

| Token        | Value     | Use                                                                |
| ------------ | --------- | ------------------------------------------------------------------ |
| `base`       | `#07080C` | the page, sheets, the splash                                       |
| `surface`    | `#101218` | cards and the tab bar                                              |
| `raised`     | `#161923` | inputs, chips, banners, toasts, your messages                      |
| `border`     | `#262B38` | decoration only: card edges, row lines, an empty progress track    |
| `edge`       | `#666C80` | outline of a control (inputs, chips, quiet buttons)                |
| `goldBorder` | `#8A6A2A` | the proposal card's outline                                        |
| `text`       | `#F5F1E8` | text                                                               |
| `text2`      | `#A8ADBD` | secondary text, unselected icons                                   |
| `gold`       | `#F5B83D` | the one accent: main button, send, selected tab, focus, the orb    |
| `onGold`     | `#14110A` | text and icons on gold                                             |
| `danger`     | `#FF5A4F` | over budget, or spending up on last month; always with the word    |

`border` is never the only edge of a control; `edge` is, because it reaches 3:1 on every surface.

Categories keep their colours, each with a dark tile:

| Category | Colour | Job            | Tile      |
| -------- | ------ | -------------- | --------- |
| `blue`   | blue   | tasks and time | `#13213F` |
| `pink`   | pink   | money spent    | `#33172A` |
| `green`  | green  | health, income | `#0F291F` |
| `yellow` | yellow | notes          | `#2E2610` |
| `purple` | purple | habits         | `#221A3A` |
| `indigo` | indigo | focus          | `#191C3F` |

`purpleDim` (`#8E76C4`) is a ticked heatmap day outside a run of three; `indigoDim` (`#6E74B8`) is
the focus chart's earlier days. A habit streak's flame is gold, on its tile or a surface.

`teal` (`#5CC8D0`, tile `#0C2A2E`) is the learning card's topic picture and one of the chart
colours; it is not a category.

`slate` (`#9DB4CF`, tile `#17202B`) is where a suggestion came from: a mail or a shared text, and
the news card's icon. A calendar source keeps `blue`. It is not a category and never a button.

`pinkDim` (`#9C5A74`) is only for the spending chart's bars that are not today's, on the pink tile.
`edge` does not reach 3:1 on the green or yellow tile, so a button never sits on a coloured tile.

Category colour says what something is about. It is not a second accent: buttons, focus and
selection stay gold or cream. Big numbers take their category colour. Small text on a tile stays
`text` or `text2`.

Home's greeting and the briefing's scene follow the hour in India (`dayPartIST()`): subah 5-11,
dopahar 11-16, shaam 16-19, raat 19-5.

### What each colour is for, and tinted cards

`semantic` in `theme.ts` names the jobs; screens ask for the job, not the hue.

| Token      | Colour          | Token      | Colour           |
| ---------- | --------------- | ---------- | ---------------- |
| `danger`   | danger red      | `calories` | warm orange      |
| `good`     | green           | `notes`    | yellow           |
| `warning`  | orange          | `habits`   | purple           |
| `tasks`    | blue            | `focus`    | indigo           |
| `money`    | pink            | `learn`    | teal             |
| `health`   | green           | `news`     | slate (and mail) |
| `water`    | sky blue        |            |                  |

A category card is **tinted, never a bright fill**: `tint[tone]` is the surface with 10% of the
colour, and a 1px edge with 25% of it (`TintedCard`, `StatCard`, a `Chip` with a `tone`; `Tile` and
`Panel` use `tileTint`, the same mix). On a tint, words are `text` or `text2`, the icon and a figure
may take the colour (4.5:1 or better, tested), and the faint edge is decoration: what a card is must
come from its icon and words. A control with its own outline (a ghost button) stays off tints,
except the `news` tint, where `edge` still reaches 3:1 (Settings).

The solid dark `tile` colours remain for the small icon squares only.

Radii: cards and tiles 24, the Assistant's input pill 28, buttons 18, inputs 16, pill for chips and
the tab indicator. Spacing comes from `space`. Touch targets are at least `size.touch` (48).

**Contrast is tested.** Body text needs 4.5:1, large text 3:1, control edges 3:1. A new
text/background, icon/background or edge/surface pair must be added to `app/src/theme/contrast.ts`.

## The main button and the glow

- One main button per screen: `Button` (`primary`) or `Fab`. It is gold with a soft glow.
- Every other button is quiet: an outline (`variant="ghost"`) or a surface.
- The glow is only behind three things: the orb, the one main button showing, and a habit's
  milestone badge once it is earned. While a button is disabled or busy it has no glow.
- Where several gold buttons can be on one screen (the Assistant's proposals), only one glows: Send
  while something is typed, otherwise the Confirm of the first open proposal (`glow={false}` on the
  rest). These are the only screens allowed a second gold button.
- The glow (`ui/Glow.tsx`) and the orb (`features/assistant/Orb.tsx`) are plain SVG, and the only
  gradients in the app. A test keeps it that way.
- A new screen adds a case that counts the `glow` test ids (`app/test-utils/glows.ts`).

## Type

Rozha One for display, headings and big numbers. Hind for everything else (it has Devanagari).
Use `AppText` with a `variant` (`hero`, `title`, `heading`, `amount`, `body`, `strong`, `button`,
`label`, `caption`) and a `tone`. Text never waits for the fonts; the system font shows until they
arrive (only the launch waits, see below). Never set `allowFontScaling={false}`. Check new screens
with the phone's font size turned up.

## Components (`app/src/components/ui/`)

| Component              | Use                                                                 |
| ---------------------- | ------------------------------------------------------------------- |
| `Screen`               | every screen: safe area, title, entrance                            |
| `AppText`              | all text                                                            |
| `Button`               | `primary` is the gold main button; `ghost` is every other button    |
| `Fab`                  | the main button as a round "+" over a list                          |
| `Glow`                 | used by the main button and the orb; not on its own                 |
| `IconButton`           | icon only; `label` is required                                      |
| `Press`                | any other tappable thing                                            |
| `TintedCard`           | a category's card, pressable or still                               |
| `StatCard`             | icon, figure, name and a mini progress bar; several share a row     |
| `SectionHeader`        | a card's or section's heading with an icon and one control          |
| `ProgressRing`         | a ring with its figure in the middle                                |
| `Donut`                | parts of a whole; every slice is also listed in words               |
| `MacroBar`             | one nutrient: grams eaten, target, percent, and the bar             |
| `WeekStrip`            | Monday to Sunday; chosen day solid, today outlined                  |
| `Scenes`               | the four time-of-day SVG scenes and `SceneHeader`                   |
| `Tile`                 | a dark tappable block in a category's colour; `detail` for parts    |
|                        | a screen reader must be able to stop on                             |
| `Row`                  | a list line with a thin divider                                     |
| `Input`, `Chip`        | fields and choices; a chosen chip is solid cream                    |
| `ChipRow`              | one line of chips that scrolls sideways; never another strip        |
| `ActionSheet`          | the extra actions behind a "⋮", a long press or a sort caption      |
| `ScreenHeader`         | back, title and "⋮", where the screen draws its own header          |
| `EmptyState`           | empty and could-not-load states, with an optional mascot and action |
| `Banner`, `Toast`      | errors, warnings, offline; a short success word                     |
| `ToggleRow`            | a setting that is on or off; the whole line is the switch           |
| `Skeleton`             | loading                                                             |
| `BigNumber`            | a total that counts to its new value (`once`: only the first time)  |
| `ProgressBar`          | how far along a goal is, with the figure written beside it          |
| `Enter`, `useEntering` | staggered entrance for the first rows of a list                     |
| `TabBar`               | the five tabs                                                       |
| `Mascot`               | the robot                                                           |

Use spacing and thin dividers before reaching for a container. Most content needs no card.

A screen shows its main button and at most a "⋮" for the rest. Don't line quiet buttons up over a
list: they wrap, crowd and compete.

Icons are Phosphor only, imported one at a time in `ui/icons.ts`.

## Tab bar

A matte `surface` bar with a 1px line above it. Home, Tasks, Money, Assistant, More, in that order.
The selected tab has a gold pill behind a dark bold icon; the others are dimmed (`text2`). Labels are
always shown.

The Assistant tab's icon is the robot's face. Selected, it is `assets/mascot/tab-face.png` (cropped
from `icon.png`) on a dark backing on the gold pill. Unselected, it is the whole head
(`tab-face-idle.png`, from `happy.png`), dimmed like the line icons: the crop's flat bottom edge must
not sit bare on the bar.

## Scenes

`Scenes.tsx` draws four original landscapes: `SceneMorning` (subah), `SceneDay` (dopahar),
`SceneEvening` (shaam) and `SceneNight` (raat: moon, stars, mountains, pines).

- At most one scene on a screen, at the head of a card (`SceneHeader`).
- Words and controls over it sit on the scrim band. Never put text straight on the art.
- Flat shapes only: no gradients, no animation (so reduce-motion needs nothing), no image files.
- No copyrighted or character art, here or anywhere.

## Every screen has these states

Loading (skeleton), empty, error, offline, pressed, disabled. Colour is never the only signal:
money carries `-` or `+`, selection has a filled shape, errors have an icon and words.

## Motion

- Springs: `fast` (400/30) for presses, `standard` (250/26) for arrivals.
- Screen arrival: short fade and a 24px slide.
- Lists: a small stagger on the first 6 rows only. Never animate every row of a long list.
- Every pressable gives feedback: it squishes a little. The main button also gives a light haptic.
  Tiles squish and tighten their corners, with a light haptic on the press.
- A `Row` takes a flat `raised` tint while pressed. No Android ripple anywhere: Android 12 draws it
  with a speckled sparkle.
- Animate on the UI thread with Reanimated. `BigNumber` is the one exception (it redraws one text).
- `useMotion()` is false under reduce-motion and in tests. Check it before animating.

Two rules learned on a real Android build:

- **Never let a navigation focus event be what makes content visible.** The first screen after
  launch may not get one. Start the entrance in a plain effect.
- **Never switch a rounded view from transparent or one fill to another.** Android can drop its
  corners. Mount a separate view (give each its own `key`), or keep it filled in both states.

Most tests run with motion off, so anything animated also needs a case in
`app/__tests__/motion.test.tsx`.

## Home

In this order, with `space.lg` around and between: greeting and date with search and bell; the week
strip; the briefing card; three `StatCard`s; four chips; "Aaj ke kaam"; the next bill's chip; "Aaj
ki khabar"; "Din ka card"; the quick actions. The "+" is quick capture, and the only glow.

- Week strip: Monday to Sunday. A tapped day's tasks show in the tasks card under "Kal ke kaam",
  "Friday ke kaam" and so on. A dot means work is open that day.
- Briefing (`features/daily/BriefingCard.tsx`): the scene of India's time of day with the day part
  and a refresh icon on its scrim, the sentences as a checklist fading in one after another, and a
  gold nudge with an arrow. Money in the sentences is masked when amounts are hidden.
- Figures: "Kaam baaki", "Aaj ka kharcha" against the month budget, "Pani" against the goal, each with
  a mini bar. Chips: Habits, Health (kcal today against the target), Learn, Suggestions with a count.
- Tasks card: the first three, ticked in place, "+N aur", and "+" for a new one.
- Quick actions: Focus Timer, Add Task, Add Expense, Log Water, Add Note.
- News on Home shows three stories and "Sab khabar".
- Each part loads, fails and retries on its own; loading is a still shape, the AI's cards shimmer. A
  failed reload keeps the figures and says they are old.
- One robot: on the briefing when it cannot load, else on the tasks card when nothing is left.
- Motion: parts fade and rise, done within 300 ms (`features/home/TileEnter.tsx`); numbers count and
  bars fill once. Reduce motion: all of it in place.

## Health

- The hub: six tiles (Calories, Nutrition, Paani, Workout, Weight, Reports), "Your Plan" (kcal,
  protein, carbs, fat and a BMI chip; a tap edits the profile), three quick actions, a Monday to
  Sunday row (a day is ticked when any food was logged) and one Hinglish suggestion from rules.
- Calories: a ring (eaten, left, goal), Today, Week and Month, the log, Estimate and Khud likho.
- Nutrition: a donut and three bars. Protein green, carbs amber, fat blue; every one is also named
  with its grams and percent. An entry without macros shows a dash and is left out, and the screen
  says so. No figure is ever made up.
- Every screen that advises says "Ye andaaza hai, doctor ya dietitian ki salah nahi." Under 18 there
  is BMI and maintenance only.

## News and Learn

- News: chips for Aaj ki khabar, India, Tech, Business, World and Saved. A story is a picture (or its
  category's tinted icon tile), category, headline up to three lines, source pill, how long ago and a
  bookmark. Pictures never hold up the list.
- Learn: a line under the header, "Din ka card", five tinted topic tiles (a tap opens that topic's
  card of the day under them), then "Quick bites": Recent and Saved. Card art is drawn per topic
  (`daily/TopicArt.tsx`), never a photo.

## Habits and Focus

- Habits: a purple hero (gold flame and counted streak, today's ring, one line), then a row per
  habit: icon tile, name, streak, seven dots and a round tick that springs in with a light haptic.
- A habit opens in place: a month heatmap from Monday, a monthly ring, the streaks and total, and
  badges for 7, 21, 30 and 100 days, dim until earned.
- The day's last tick: a one-second burst of dots from the ring, once a day. Reduce motion: none.
- Motivation lines (`features/habits/motivation.ts`) are the app's own, calm, without "!".
- Focus: an indigo card with the big countdown ring; today's total and a seven-day chart below. The
  screen stays on only while the time runs. Stopping asks first.

## Notes, tasks and Recently Deleted

- Header: back, "Notes", "⋮" (new folder, sort, Recently Deleted with a count, and the chosen
  folder's rename and delete). Then search, one strip of folder chips with their counts ("Sab
  notes" first, a "+" chip last) and the current sort as a small caption.
- Task rows are cards tinted `tasks`; the list has no dividers then.
- Settings is one tinted (`news`) card per section; Money's figures sit on `money` cards.
- Notes are cards tinted `notes` with a thin yellow edge: title, two lines of preview, then folder tag, date and a
  bell. A locked note shows its title and a lock only, never its text.
- Swipe left deletes, with "Note delete hua" and "Undo" for 5 seconds. A long press and the screen
  reader's actions give Delete too, so the swipe is never the only way. No bin on a card.
- A folder is made only from a "Naya folder" control, never from typed text.
- Recently Deleted (notes and tasks) is a full-screen sheet; a row has restore and a "⋮" with
  "Delete forever".

## Suggestions

- A card opens as a bottom sheet on `base`: source tile, title (Rozha One), the why, "Noticed ...",
  "Suggested steps" (dashed circles), "Decisions and updates" (arrows, each with its source),
  "Resources" (a row that opens the mail, event or link, or shows the shared text), and a bar with
  the bin and the one gold "Task banao". "Task banao" opens the usual preview, whose Confirm is then
  the one glow. Clashes are a `raised` box with a warning icon: "N events clash karte hain".
- Sharing into the app shows the thinking robot with "Soch raha hoon...", then the card.

## Money

- Month switcher, then the big ring (the month's spend, "x% of budget used"), then Income, Budget
  and "Safe to spend ₹/din" in whole rupees. Everything below follows the chosen month.
- Over budget: the ring, warning icon and words turn `danger` red, and the words say "over". The
  80% and "Budget poora" warnings stay gold.
- Donut and per-category rings take `chart.palette`, in order. Every slice is also listed with its
  name, percent and amount.
- Hide amounts: every amount goes through `useAmounts()` (`lib/privacy.ts`), which shows "₹ ••••"
  and reads "amount hidden". A new screen with money uses it. Fields being typed in are not masked.
- Tabs: Transactions, Categories, Trends, Merchants, Bills, Accounts. Bills and Accounts are about
  now, so they drop the month switcher and the ring.
- `Panel` is the still version of `Tile`, for a total: balances (green), bills due this week (blue),
  top 3 expenses (pink). `Badge` is a small word on a line ("Split", "Default"), never a control.
- Category trend: a six-month line and a chip that says "Up" (danger, arrow up), "Down" (green,
  arrow down) or "Same". The words carry it; the colour only repeats them.
- Spend calendar: pink at five strengths (`chart.heat`), the day's number dark from the fourth.
  Every day says its amount and level to a screen reader.
- Overdue bills are words with a warning icon, not red.

## The Assistant

- The orb lives here and nowhere else (`features/assistant/Orb.tsx`): idle it breathes (scale 1 to
  1.04 over about 4 s) with a soft glow pulse and a blink now and then; thinking it looks aside with
  a slowly turning light and a brighter glow, beside the words "Soch raha hoon..."; a new proposal
  gives one soft pulse; an error or a used-up quota dims it with no glow. With messages it moves into
  the header as a small avatar. Beside each assistant message it is a still mark (`OrbMark`).
- Header (with messages): the avatar, "Assistant" and the "Nayi chat" icon button, then the "Sirf
  sujhav" line across the full width, never cut off. In development it keeps `size.toolsGutter`
  free on the right for Expo's floating gear.
- Nayi chat clears the chat on screen only. It asks first if a proposal is still open, and waits
  while a reply or a save is on its way.
- Your messages: right, on `raised` with a 1px border. Assistant text: left, no bubble, with the
  orb mark.
- Proposal card: `surface` with a gold-tinted 1px outline, a category tile with its icon, the key
  fields, and Edit, Cancel, Confirm. It says it is an AI suggestion that saves only on Confirm.
  Saved: a gold check springs in, then the card folds into a quiet "Saved" line. Cancelled: the card
  dims and says nothing was saved.
- Input: a floating pill above the tab bar; the send circle is gold only when there is text. No mic.
- Web answers: while searching, a small thinking orb beside "Web par dekh raha hoon...". The answer
  is its own bordered card: "Web se" with a globe, the text, and a text chip per source (48dp, no
  favicons). Capped or failed searches say so with a warning icon and words. Chat is unchanged.
- Motion: messages fade in with an 8px rise over about 200 ms. Reduce motion: a still orb, no
  pulses, instant changes. The orb stops whenever its screen is not in front.

## Mascot

`happy` (something done), `thinking` (AI working), `sleepy` (late, or offline), `celebrating`
(goal hit). Only on empty states, errors, first launch and celebrations. One per screen, never in
the tab bar (except the Assistant tab's face). A missing picture renders nothing.

Original robot only. No Doraemon artwork.

## Launch

The native splash (`expo-splash-screen` in `app.json`) and `features/launch/LaunchScreen.tsx` are
the same picture: `base`, the happy robot `size.splashMascot` wide in the middle of the window.
Tests keep the two in step; change them together. The native one has no text, and it only changes
with a new APK. `LaunchGate` lays the copy over everything from the first frame, so the native splash
lifts off the copy and never off the app (Android can flash whatever is underneath). The app then
fades the copy into the first screen; a start slower than 600 ms shows the name (Rozha One) while it
waits, and after 4 s it opens with the system font. Don't give the native splash a fade of its own,
and don't add a second loading screen for the session or the fonts.

## Voice

Short, human Hinglish for empty states and errors: "Aaj kuch kharch nahi hua." "Net nahi hai, jo
likha woh safe hai." Only promise what the code really does. No exclamation-mark cheering.

## Banned

- Gradients, except inside the orb and the glow component. (Tinted cards and scenes are flat fills.)
- A bright filled category tile.
- A second scene on a screen.
- Glows, except behind the orb, the one main button showing and an earned habit badge.
- Glassmorphism, blur, neon, shadows, elevation, purple-to-blue.
- A second accent colour, or a second main button on a screen.
- The orb outside the Assistant.
- A card around everything.
- Inter or Space Grotesk.
- Emoji as icons, or a second icon set.
- Placeholder names or fake data.
- Raw hex values in components, and per-screen colour overrides.
- Spinners.
