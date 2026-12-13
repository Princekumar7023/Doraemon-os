/**
 * Every colour, spacing, radius, type size and motion value in the app.
 * Nothing else may hold a hex value. Rules: docs/design/ui-style-guide.md.
 * New text/background pairs must be added to contrast.ts.
 */

export const color = {
  /** Surfaces, darkest to lightest. All solid. */
  base: '#12162B', // the page
  raised: '#1A1F3B', // tab bar, blocks
  higher: '#232949', // inputs, pressed rows, banners
  top: '#2D3459', // sheets and toasts

  text: '#F6F1E8',
  text2: '#AEB4D2',

  /** Outlines of inputs and controls. */
  edge: '#6C74A0',
  /** The same edge on the `top` surface, where `edge` is below 3:1. */
  edgeOnTop: '#858DB8',
  /** Decoration only: never the sole boundary of a control. */
  divider: '#262C4D',

  /** Accents, one job each. */
  yellow: '#FFD257', // brand and the one main button per screen
  yellowEdge: '#A87A1E', // the side of that button
  onYellow: '#12162B',
  pink: '#FF93B7', // money
  blue: '#86B6FF', // tasks and time
  green: '#74DDA9', // health and income
  indigo: '#B5B9FF', // night
} as const;

export const tile = {
  pink: '#3C2038',
  blue: '#1C2E55',
  green: '#17342C',
  yellow: '#3B3419',
} as const;

/** The day-arc tile on Home: its tint and its accent follow the hour in India. */
export const dayTint = {
  subah: { background: '#3F2A36', accent: color.pink },
  dopahar: { background: '#1E3560', accent: color.blue },
  shaam: { background: '#3E3216', accent: color.yellow },
  raat: { background: '#1C2150', accent: color.indigo },
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 32, xxxl: 48 } as const;

export const radius = { tile: 28, tilePressed: 22, button: 18, input: 16, pill: 999 } as const;

export const size = {
  /** The smallest touch target. */
  touch: 48,
  icon: 24,
  iconSmall: 18,
  checkbox: 26,
  /** The thickness of a progress bar. */
  bar: 12,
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
} as const;

export const stroke = { divider: 1, control: 2 } as const;

/** How far the main button's face sits above its side, and sinks when pressed. */
export const sink = 4;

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
  heading: { fontSize: 22, lineHeight: 32, family: family.display, weight: '700' },
  amount: { fontSize: 22, lineHeight: 30, family: family.display, weight: '700' },
  body: { fontSize: 16, lineHeight: 24, family: family.body, weight: '400' },
  strong: { fontSize: 17, lineHeight: 26, family: family.semibold, weight: '600' },
  button: { fontSize: 17, lineHeight: 26, family: family.bold, weight: '700' },
  label: { fontSize: 14, lineHeight: 22, family: family.medium, weight: '500' },
  caption: { fontSize: 13, lineHeight: 20, family: family.body, weight: '400' },
} as const;

/** The phone's font-size setting is honoured; only the already large display sizes are capped. */
export const maxFontScale = { display: 1.3, tab: 1.2 } as const;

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
  stagger: { stepMs: 40, max: 6 },
  countUpMs: 600,
  pulseMs: 800,
  pulseLow: 0.55,
  toastMs: 2500,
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

/**
 * The new direction, as a pilot: near-black, matte, one warm gold accent. Only the Assistant screen
 * uses it; every other screen keeps the look above until the UI v2 task makes this global.
 * Rules: "New direction (pilot)" in docs/design/ui-style-guide.md. Pairs are in contrast.ts.
 */
export const v2 = {
  color: {
    base: '#07080C', // the page
    surface: '#101218', // cards
    raised: '#161923', // the input pill, the user's messages, banners
    /** 1px decoration around cards and messages: never the only edge of a control. */
    border: '#262B38',
    /** The outline of a control (input pill, quiet buttons): 3:1 on every v2 surface. */
    edge: '#666C80',
    /** The proposal card's gold-tinted outline. */
    goldBorder: '#8A6A2A',
    text: '#F5F1E8',
    text2: '#A8ADBD',
    gold: '#F5B83D',
    onGold: '#14110A',
    /** What the orb is drawn with. */
    orbDeep: '#2A1E08',
    orbHighlight: '#FFE7B0',
    /** Categories keep their colours: blue tasks, pink money, green health and income, yellow notes. */
    blue: color.blue,
    pink: color.pink,
    green: color.green,
    yellow: color.yellow,
  },
  /** The soft gold glow: only behind the orb and the one main button that is showing. */
  glow: 'rgba(245,184,61,0.25)',
  glowOpacity: 0.25,
  radius: { card: 24, input: 28, button: 18, pill: 999 },
  size: {
    orb: 160,
    /** The orb once the chat has messages, in the header. */
    orbAvatar: 40,
    /** Beside each of the assistant's messages. */
    orbMini: 28,
    send: 48,
    /** The coloured square at the top of a proposal. */
    iconTile: 40,
    /** How far a glow reaches past its button. */
    glowSpread: 14,
    /** Room at the right of the header for Expo's floating gear (52 wide, 16 in). Development only. */
    toolsGutter: 72,
  },
  motion: {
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
    /** Messages: a short rise and fade. */
    rise: 8,
    riseMs: 200,
    /** How long the gold check shows before the card folds into "Saved". */
    savedHoldMs: 900,
  },
} as const;

export type Accent = 'yellow' | 'pink' | 'blue' | 'green' | 'indigo';
export type TileTone = keyof typeof tile;
