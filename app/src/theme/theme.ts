/**
 * Every colour, spacing, radius, type size and motion value in the app.
 * Nothing else may hold a hex value. Rules: docs/design/ui-style-guide.md.
 * New text/background pairs must be added to contrast.ts.
 *
 * The look: near-black, matte, one warm gold accent.
 */

export const color = {
  /** Surfaces, darkest to lightest. All solid. */
  base: '#07080C', // the page
  surface: '#101218', // cards and the tab bar
  raised: '#161923', // inputs, chips, banners, toasts, the user's messages

  /** 1px decoration around cards and under rows: never the only edge of a control. */
  border: '#262B38',
  /** The outline of a control (inputs, chips, quiet buttons): 3:1 on every surface. */
  edge: '#666C80',
  /** The proposal card's gold-tinted outline. */
  goldBorder: '#8A6A2A',

  text: '#F5F1E8',
  text2: '#A8ADBD',

  /** The one accent: the main button, the selected tab, focus and the orb. */
  gold: '#F5B83D',
  onGold: '#14110A',

  /** Over budget, or spending up on last month. Always with the word, never colour alone. */
  danger: '#FF5A4F',

  /** What the orb is drawn with. */
  orbDeep: '#2A1E08',
  orbHighlight: '#FFE7B0',

  /** Categories, one job each: tasks, money spent, health and income, notes. */
  blue: '#86B6FF',
  pink: '#FF93B7',
  green: '#74DDA9',
  yellow: '#FFD257',
  /** The day's learning card, and one of the chart colours. */
  teal: '#5CC8D0',
  /** Habits, and only habits. The streak flame stays gold. */
  purple: '#C3A6F5',
  /** A heatmap day outside a run of three: dimmer, still 3:1 on the page and dark enough for its number. */
  purpleDim: '#8E76C4',
  /** The focus timer, and only that. */
  indigo: '#A5ACFF',
  /** The chart's earlier days: dimmer, still 3:1 on a card. */
  indigoDim: '#6E74B8',

  /** The bars of the spending chart that are not today's: quieter pink, still 3:1 on its tile. */
  pinkDim: '#9C5A74',

  /** Steel blue: where a suggestion came from, a mail or a shared text. Calendar stays `blue`. */
  slate: '#9DB4CF',
} as const;

/** The dark tile of each category. */
export const tile = {
  blue: '#13213F',
  pink: '#33172A',
  green: '#0F291F',
  yellow: '#2E2610',
  teal: '#0C2A2E',
  purple: '#221A3A',
  indigo: '#191C3F',
  slate: '#17202B',
} as const;

/** The day-arc tile on Home: its tint and its accent follow the hour in India. */
export const dayTint = {
  subah: { background: tile.pink, accent: color.pink },
  dopahar: { background: tile.blue, accent: color.blue },
  shaam: { background: tile.yellow, accent: color.yellow },
  // Not `surface`: the briefing's icon tile sits on a card of that colour.
  raat: { background: color.raised, accent: color.text2 },
} as const;

/** Charts on Home and Money. */
export const chart = {
  /** The unfilled part of a ring: the ring's own colour, faint. Decoration only. */
  trackOpacity: 0.22,
  /**
   * The donut's slices and the category rings, in this order; neighbours are far apart in hue.
   * Never gold, yellow or the danger red: those say a budget is nearly or already over.
   */
  palette: [color.pink, color.blue, color.green, color.purple, '#E8906F', color.teal],
  /** The surface showing between two slices. */
  sliceGap: 3,
  /** The spend calendar: how strong the pink is on each of the five steps. */
  heat: [0.15, 0.3, 0.45, 0.75, 1],
  /** From this step the day's number is dark, to stay readable. */
  heatDarkFrom: 4,
} as const;

/** The soft gold glow: only behind the orb and the one main button showing. */
export const glow = { opacity: 0.25, spread: 14 } as const;

/** The page behind a bottom sheet: `base`, mostly opaque. */
export const opacity = { scrim: 0.7 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 32, xxxl: 48 } as const;

export const radius = {
  card: 24,
  cardPressed: 20,
  /** The Assistant's input pill. */
  composer: 28,
  button: 18,
  input: 16,
  /** A day in the spend calendar. */
  heat: 8,
  pill: 999,
} as const;

export const size = {
  /** The smallest touch target. */
  touch: 48,
  icon: 24,
  iconSmall: 18,
  checkbox: 26,
  /** The thickness of a progress bar. */
  bar: 12,
  /** A goal ring on Home, and the small one for today's tasks. */
  ring: { large: 124, small: 56, mini: 48 },
  ringStroke: { large: 10, small: 6, mini: 5 },
  /** The narrowest a briefing chip may be before the row wraps. */
  briefChip: 88,
  /** The learning card's picture of its topic. */
  topicTile: 64,
  topicIcon: 36,
  /** The Money screen's big spend ring and category donut. */
  spendRing: { diameter: 216, stroke: 16 },
  donut: { diameter: 200, stroke: 28 },
  /** The colour key beside a name in the donut's legend. */
  swatch: 14,
  /** A category's six months as a small line. */
  sparkline: { width: 72, height: 24, line: 2 },
  /** The six-month trend chart. */
  trendChart: { height: 120, bar: 24, barMin: 4, barRadius: 4, baseline: 2 },
  /** The seven-day spending chart. */
  spendChart: { height: 72, bar: 18, barMin: 4, barRadius: 4, baseline: 2 },
  /** The robot on a Home card. */
  mascotCard: 72,
  /** The round "+" button. */
  fab: 56,
  /** A text box with several lines, before it starts to scroll. */
  multilineMax: 112,
  mascotSmall: 72,
  mascot: 140,
  mascotLarge: 180,
  /** The robot on the splash: the same width as `imageWidth` of expo-splash-screen in app.json. */
  splashMascot: 160,
  /** Extra room at the bottom of a list so its last row can be scrolled clear of the "+". */
  fabClearance: 96,
  tabPill: { width: 60, height: 32 },
  /** The robot's face on the Assistant tab: the cropped picture's shape (155 x 96). */
  tabFace: { width: 39, height: 24 },
  /** The whole head, shown while that tab is not selected (160 x 107). */
  tabFaceIdle: { width: 36, height: 24 },
  /** The Assistant's orb, in the middle of an empty chat. */
  orb: 160,
  /** The orb once the chat has messages, in the header. */
  orbAvatar: 40,
  /** Beside each of the assistant's messages. */
  orbMini: 28,
  send: 48,
  /** The coloured square at the top of a proposal. */
  iconTile: 40,
  /** A suggestion's source icon tile, and a step's dashed circle. */
  sourceTile: 40,
  stepMark: 20,
  /** The habit screens: a streak or calendar dot, the round tick, the hero's flame, the burst. */
  dot: 8,
  tick: 32,
  flame: 40,
  burst: 72,
  /** Room at the right of the header for Expo's floating gear (52 wide, 16 in). Development only. */
  toolsGutter: 72,
  /** The coloured edge down a note card. */
  cardEdge: 3,
  /** What a card swiped left uncovers, and how far it must go to count. */
  swipeAction: 120,
  swipeThreshold: 72,
} as const;

export const stroke = {
  divider: 1,
  /** The outline of an input, chip or quiet button. */
  control: 1,
  /** A drawn mark that must not look faint: a checkbox, the saved ring. */
  mark: 2,
} as const;

export const family = {
  display: 'RozhaOne_400Regular',
  body: 'Hind_400Regular',
  medium: 'Hind_500Medium',
  semibold: 'Hind_600SemiBold',
  bold: 'Hind_700Bold',
} as const;

/** `weight` is used only while the fonts are still loading, or if they fail to. */
export const type = {
  hero: { fontSize: 48, lineHeight: 62, family: family.display, weight: '700' },
  title: { fontSize: 32, lineHeight: 44, family: family.display, weight: '700' },
  /** The learning card's title: the title size, set tighter. */
  cardTitle: { fontSize: 32, lineHeight: 38, family: family.display, weight: '700' },
  heading: { fontSize: 22, lineHeight: 32, family: family.display, weight: '700' },
  amount: { fontSize: 22, lineHeight: 30, family: family.display, weight: '700' },
  body: { fontSize: 16, lineHeight: 24, family: family.body, weight: '400' },
  strong: { fontSize: 17, lineHeight: 26, family: family.semibold, weight: '600' },
  button: { fontSize: 17, lineHeight: 26, family: family.bold, weight: '700' },
  label: { fontSize: 14, lineHeight: 22, family: family.medium, weight: '500' },
  caption: { fontSize: 13, lineHeight: 20, family: family.body, weight: '400' },
} as const;

/** The phone's font-size setting is honoured; only the already large display sizes are capped. */
export const maxFontScale = { display: 1.3, tab: 1.2, chart: 1.4 } as const;

export const motion = {
  /** Off under Jest, so that everything is where it ends up at once. */
  enabled: process.env.NODE_ENV !== 'test',
  spring: {
    fast: { stiffness: 400, damping: 30, mass: 1 },
    standard: { stiffness: 250, damping: 26, mass: 1 },
  },
  fadeMs: 180,
  slide: 24,
  pressScale: 0.97,
  /** How long a finger rests on a tile before it counts as a press and not a scroll. */
  pressDelayMs: 80,
  stagger: { stepMs: 40, max: 6 },
  countUpMs: 600,
  /** The burst when the day's last habit is ticked. */
  celebrateMs: 1000,
  pulseMs: 800,
  pulseLow: 0.55,
  toastMs: 2500,
  /** How long "Undo" stays after a delete. */
  undoMs: 5000,
  /** The Assistant's orb. */
  orb: {
    /** Idle breathing: scale 1 to `breathScale` and back, over `breathMs`. */
    breathMs: 4000,
    breathScale: 1.04,
    /** A blink now and then, and how long it takes. */
    blinkEveryMs: 5200,
    blinkMs: 140,
    /** Thinking: one turn of the highlight, and how far the eyes look aside. */
    turnMs: 2400,
    look: 6,
    /** Proposal ready: one soft pulse. */
    pulseScale: 1.08,
  },
  /** The Assistant's chat. */
  chat: {
    /** Messages: a short rise and fade. */
    rise: 8,
    riseMs: 200,
    /** How long the gold check shows before the card folds into "Saved". */
    savedHoldMs: 900,
  },
  /**
   * Home's tiles arriving, one a beat after another. With nine tiles the last one is done at
   * 8 x stepMs + enterMs, which stays within 300 ms.
   */
  home: { stepMs: 15, enterMs: 180, rise: 12 },
  /** The briefing and learning cards. */
  daily: {
    /** The briefing's lines fade in one after another, this far apart. */
    lineStepMs: 140,
    /** "Aur ek": how far the old card leaves and the new one arrives from, and how long it takes. */
    swap: 48,
    swapMs: 260,
    /** One turn of the refresh icon. */
    spinMs: 500,
  },
  /** Opening the app. */
  launch: {
    /** Past this, the splash is handed to its copy in the app, which adds the name. */
    slowMs: 600,
    /** Past this, the app opens with whatever it has. */
    giveUpMs: 4000,
    fadeMs: 250,
    /** Time for Android to take the native splash away before the copy starts to fade. */
    handoffMs: 150,
    /** How far the waiting robot floats, and how long each half takes. */
    bob: 4,
    bobMs: 1200,
  },
} as const;

export type Accent = 'gold' | 'yellow' | 'pink' | 'blue' | 'green' | 'purple' | 'indigo' | 'slate';
export type TileTone = keyof typeof tile;
