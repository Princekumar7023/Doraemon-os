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
screen, never in the tab bar. A missing picture renders nothing.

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

## Banned

- Gradients, glassmorphism, blur, neon, glows, shadows, purple-to-blue.
- A card around everything.
- Inter or Space Grotesk.
- Emoji as icons, or a second icon set.
- Placeholder names or fake data.
- Raw hex values in components.
- Spinners.
