# Doraemon UI style guide

The brand sheets in `docs/design/brand/` are the reference for the look. If words and sheets
disagree, the sheets win. One exception: the sunflower on sheets 1, 3 and 4 is replaced by the
robot mascot (`brand/robot-mascot.png`), and the streak is 7 small dots, not petals.

Dark only in V1.

## Tokens

Every value lives in `app/src/theme/theme.ts`. Components never hold a hex or `rgb()` value.
Style with `StyleSheet` and these tokens, not Tailwind classes.

| Surface  | Value     | Use                     |
| -------- | --------- | ----------------------- |
| `base`   | `#12162B` | the page                |
| `raised` | `#1A1F3B` | tab bar                 |
| `higher` | `#232949` | inputs, banners         |
| `top`    | `#2D3459` | sheets and toasts       |

Text is `text` (cream `#F6F1E8`) or `text2` (`#AEB4D2`).

Control outlines are `edge` (`#6C74A0`). On the `top` surface use `edgeOnTop` (`#858DB8`), because
`edge` is below 3:1 there. `useEdge()` picks the right one; a sheet provides
`SurfaceContext` `'top'`. `divider` is decoration only and never the sole edge of a control.

Each accent has one job:

| Accent   | Job                                   | Tile      |
| -------- | ------------------------------------- | --------- |
| `yellow` | brand, the one main button per screen | `#3B3419` |
| `pink`   | money spent                           | `#3C2038` |
| `blue`   | tasks and time                        | `#1C2E55` |
| `green`  | health, income                        | `#17342C` |
| `indigo` | night                                 |           |

Big numbers take their accent. Small text on a tile stays `text` or `text2`.

The Home day-arc tile follows the hour in India (`dayPartIST()` and `dayTint`): subah 5-11,
dopahar 11-16, shaam 16-19, raat 19-5.

Radii: tile 28, button 18, input 16, pill for chips and the tab indicator. Spacing comes from
`space`. Touch targets are at least `size.touch` (48).

**Contrast is tested.** Body text needs 4.5:1, large text 3:1, control edges 3:1. A new
text/background or edge/surface pair must be added to `app/src/theme/contrast.ts`.

## Type

Rozha One for display, headings and big numbers. Hind for everything else (it has Devanagari).
Use `AppText` with a `variant` (`hero`, `title`, `heading`, `amount`, `body`, `strong`, `button`,
`label`, `caption`) and a `tone`. Text never waits for the fonts; the system font shows until they
arrive (only the launch waits, see below). Never set `allowFontScaling={false}`. Check new screens with the phone's font size turned
up.

## Components (`app/src/components/ui/`)

| Component              | Use                                                                 |
| ---------------------- | ------------------------------------------------------------------- |
| `Screen`               | every screen: safe area, title, entrance                            |
| `AppText`              | all text                                                            |
| `Button`               | `primary` is the yellow key (one per screen); `ghost` for the rest  |
| `Fab`                  | the main button as a round "+" over a list                          |
| `IconButton`           | icon only; `label` is required                                      |
| `Press`                | any other tappable thing                                            |
| `Tile`                 | a chunky tappable coloured block                                    |
| `Row`                  | a list line with a thin divider                                     |
| `Input`, `Chip`        | fields and choices                                                  |
| `EmptyState`           | empty and could-not-load states, with an optional mascot and action |
| `Banner`, `Toast`      | errors, warnings, offline; a short success word                     |
| `Skeleton`             | loading                                                             |
| `BigNumber`            | a total that counts to its new value                                |
| `ProgressBar`          | how far along a goal is, with the figure written beside it          |
| `Enter`, `useEntering` | staggered entrance for the first rows of a list                     |
| `Mascot`               | the robot                                                           |

Use spacing and thin dividers before reaching for a container. Most content needs no card.

Icons are Phosphor only, imported one at a time in `ui/icons.ts`.

## Every screen has these states

Loading (skeleton), empty, error, offline, pressed, disabled. Colour is never the only signal:
money carries `-` or `+`, selection has a filled shape, errors have an icon and words.

## Motion

- Springs: `fast` (400/30) for presses, `standard` (250/26) for arrivals.
- Screen arrival: short fade and a 24px slide.
- Lists: a small stagger on the first 6 rows only. Never animate every row of a long list.
- Every pressable gives feedback. Main buttons sink 4px. Tiles squish and tighten their corners.
- Animate on the UI thread with Reanimated. `BigNumber` is the one exception (it redraws one text).
- `useMotion()` is false under reduce-motion and in tests. Check it before animating.

Two rules learned on a real Android build:

- **Never let a navigation focus event be what makes content visible.** The first screen after
  launch may not get one. Start the entrance in a plain effect.
- **Never switch a rounded view from transparent to filled.** Android can drop its corners. Mount
  a separate view instead.

Most tests run with motion off, so anything animated also needs a case in
`app/__tests__/motion.test.tsx`.

## Mascot

`happy` (something done), `thinking` (AI working), `sleepy` (late, or offline), `celebrating`
(goal hit). Only on empty states, first launch, the assistant avatar and celebrations. One per
screen, never in the tab bar (except the Assistant tab's face, see the pilot section). A missing
picture renders nothing.

Original robot only. No Doraemon artwork.

## Launch

The native splash (`expo-splash-screen` in `app.json`) and `features/launch/LaunchScreen.tsx` are
the same picture: `base`, the happy robot `size.splashMascot` wide in the middle of the window. A
test keeps the two in step; change them together. The native one has no text. `LaunchGate` lays
the copy over everything from the first frame, so the native splash lifts off the copy and never off
the app (Android can flash whatever is underneath). The app then fades the copy into the first
screen; a start slower than 600 ms shows the name (Rozha One) while it waits, and after 4 s it opens
with the system font. Don't give the native splash a fade of its own, and don't add a second loading
screen for the session or the fonts.

## Voice

Short, human Hinglish for empty states and errors: "Aaj kuch kharch nahi hua." "Net nahi hai, jo
likha woh safe hai." Only promise what the code really does. No exclamation-mark cheering.

## New direction (pilot)

The Assistant screen is the pilot of a new look. **Only that screen uses it.** Every other screen,
and the tab bar, keep the look above until the planned UI v2 task makes this one global. The tokens
are a separate set, `v2` in `app/src/theme/theme.ts`; the screen's building blocks are in
`app/src/features/assistant/ui.tsx`. A test keeps `v2` inside `features/assistant/`.

Near-black, matte, one warm gold accent.

| Token        | Value                    | Use                                                  |
| ------------ | ------------------------ | ---------------------------------------------------- |
| `base`       | `#07080C`                | the page                                             |
| `surface`    | `#101218`                | cards                                                |
| `raised`     | `#161923`                | the input pill, your messages, notices               |
| `border`     | `#262B38`                | 1px decoration only                                  |
| `edge`       | `#666C80`                | outline of a control (input pill, quiet buttons)     |
| `goldBorder` | `#8A6A2A`                | the proposal card's outline                          |
| `text`       | `#F5F1E8`                | text                                                 |
| `text2`      | `#A8ADBD`                | secondary text                                       |
| `gold`       | `#F5B83D`                | the one accent: main button, send, orb, focus        |
| `onGold`     | `#14110A`                | text and icons on gold                               |
| glow         | gold at 25%              | only behind the orb and the one main button showing  |

`edge` is the brief's `border` made lighter, because a control outline must reach 3:1 on every v2
surface (the brief allowed raising contrast, never lowering it).

Categories keep their colours: blue tasks, pink money, green health and income, yellow notes, each
on its existing tile colour.

Radii: cards 24, input pill 28, buttons 18. Fonts unchanged: Rozha One for display, Hind for body.

Rules:

- Glow only on two things: the orb, and one button at a time (Send while there is text, otherwise
  the Confirm of the first open proposal). Never more than the orb and one button.
- Glow and the orb's gradient are plain SVG (`Glow.tsx`, `Orb.tsx`), the only gradients allowed in
  the app. No blur, glass, shadows or elevation. No emoji; Phosphor icons only.
- The orb (`Orb.tsx`): idle breathes (scale 1 to 1.04 over about 4 s) with a soft glow pulse and a
  blink now and then; thinking looks aside with a slowly turning light and a brighter glow, beside
  the words "Soch raha hoon..."; a new proposal gives one soft pulse; an error or a used-up quota
  dims it with no glow. With messages it moves into the header as a small avatar. Beside each
  assistant message it is a still mark (`OrbMark`).
- Header (with messages): the avatar, "Assistant" and the "Nayi chat" icon button, then the "Sirf
  sujhav" line across the full width, never cut off. In development it keeps `v2.size.toolsGutter`
  free on the right for Expo's floating gear.
- Nayi chat clears the chat on screen only. It asks first if a proposal is still open, and waits
  while a reply or a save is on its way. No glow.
- Your messages: right, on `raised` with a 1px border. Assistant text: left, no bubble, with the
  orb mark.
- Proposal card: gold-tinted 1px outline, a coloured icon tile by type, the key fields, and Edit,
  Cancel, Confirm. Confirm is the single gold button. It says it is an AI suggestion that saves
  only on Confirm. Saved: a gold check springs in, then the card folds into a quiet "Saved" line.
  Cancelled: the card dims and says nothing was saved.
- Input: a floating pill above the tab bar; the send circle is gold (with glow) only when there is
  text. No mic.
- Motion: messages fade in with an 8px rise over about 200 ms; springs from `motion.spring`; a light
  haptic on Confirm. Reduce motion: a still orb, no pulses, instant changes. The orb stops whenever
  its screen is not in front. Everything runs on the UI thread with Reanimated.
- The floor still holds: text 4.5:1 and large text 3:1 (the `v2` pairs in `contrast.ts`, tested),
  control edges 3:1, touch targets 48, large font sizes, labels on icon-only controls, and colour
  is never the only signal.

The Assistant tab's icon is the robot's face (`assets/mascot/tab-face.png`, cropped from
`icon.png`), the one exception to "never in the tab bar". Selected, it sits on a dark backing on the
yellow pill; unselected it is dimmed like the line icons.

## Banned

- Gradients, glassmorphism, blur, neon, glows, shadows, purple-to-blue. (The pilot's orb and one
  glowing button are the only exception; see above.)
- A card around everything.
- Inter or Space Grotesk.
- Emoji as icons, or a second icon set.
- Placeholder names or fake data.
- Raw hex values in components.
- Spinners.
