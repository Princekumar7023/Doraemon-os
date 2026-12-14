import { blend, chart, color, dayTint, opacity, scene, semantic, tile, tileTint, tint } from './theme';

export { blend };

/** WCAG relative luminance of a #RRGGBB colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** WCAG minimums: small text, large text, and the edge of a control. */
export const MIN = { body: 4.5, large: 3, edge: 3 } as const;

export type Pair = { name: string; fg: string; bg: string; min: number };

const surfaces = { base: color.base, surface: color.surface, raised: color.raised };
const categories = { blue: color.blue, pink: color.pink, green: color.green, yellow: color.yellow };
const accents = {
  ...categories,
  teal: color.teal,
  purple: color.purple,
  indigo: color.indigo,
  slate: color.slate,
  orange: color.orange,
  sky: color.sky,
  coral: color.coral,
};
const words = { text: color.text, text2: color.text2 };
const tiles = Object.fromEntries(Object.entries(tile).map(([name, value]) => [`${name} tile`, value]));

const pairs = (
  fgs: Record<string, string>,
  bgs: Record<string, string>,
  min: number,
): Pair[] =>
  Object.entries(fgs).flatMap(([fgName, fg]) =>
    Object.entries(bgs).map(([bgName, bg]) => ({ name: `${fgName} on ${bgName}`, fg, bg, min })),
  );

/** Every text/background, icon/background and edge/surface combination the app is allowed to use. */
export const CONTRAST_PAIRS: Pair[] = [
  // Tinted cards: cream and secondary words, the category's own figure and icon, the gold action
  // line and the red "over", on every tint.
  ...Object.entries(tint).flatMap(([name, card]) =>
    pairs(
      { ...words, gold: color.gold, danger: color.danger, [name]: semantic[name as keyof typeof semantic] },
      { [`${name} card`]: card.fill },
      MIN.body,
    ),
  ),
  ...Object.entries(tileTint).flatMap(([name, card]) =>
    pairs(
      { ...words, gold: color.gold, danger: color.danger, [name]: color[name as keyof typeof tileTint] },
      { [`${name} tinted tile`]: card.fill },
      MIN.body,
    ),
  ),
  // Words on a scene sit on the scrim, in cream: measured over every colour a scene can put there.
  ...Object.entries(scene).flatMap(([name, layers]) =>
    Object.entries(layers).flatMap(([layer, value]) =>
      pairs({ text: color.text }, { [`${name} ${layer} scrim`]: blend(color.base, value, opacity.scrim) }, MIN.body),
    ),
  ),
  // Cream, secondary text, gold and the category colours, as words or icons on any surface.
  ...pairs({ ...words, gold: color.gold, ...accents }, surfaces, MIN.body),
  // Cream and secondary text on the category tiles and the day-arc tints.
  ...pairs(
    words,
    {
      ...tiles,
      ...Object.fromEntries(Object.entries(dayTint).map(([name, tint]) => [`${name} tint`, tint.background])),
    },
    MIN.body,
  ),
  // "Over budget": the word, the icon and the ring, on any surface or category tile. Held to the
  // figure for words, which covers the 3:1 the icon and ring need.
  ...pairs({ danger: color.danger }, { ...surfaces, ...tiles }, MIN.body),
  // A category's colour on its own tile.
  ...pairs({ blue: color.blue }, { 'blue tile': tile.blue }, MIN.body),
  ...pairs({ pink: color.pink }, { 'pink tile': tile.pink }, MIN.body),
  ...pairs({ green: color.green }, { 'green tile': tile.green }, MIN.body),
  ...pairs({ yellow: color.yellow }, { 'yellow tile': tile.yellow }, MIN.body),
  // A suggestion's source: slate (mail, share) and blue (calendar) on their tiles.
  ...pairs({ slate: color.slate }, { 'slate tile': tile.slate }, MIN.body),
  // The learning card's topic icon.
  ...pairs({ teal: color.teal }, { 'teal tile': tile.teal }, MIN.body),
  // Habits: purple on its tile, the gold flame there, the numbers on a ticked day, and the check.
  ...pairs({ purple: color.purple, gold: color.gold }, { 'purple tile': tile.purple }, MIN.body),
  ...pairs({ onGold: color.onGold }, { 'purple day': color.purple, 'dim purple day': color.purpleDim }, MIN.body),
  ...pairs({ 'dim purple': color.purpleDim }, { base: color.base, surface: color.surface }, MIN.edge),
  ...pairs({ base: color.base }, { 'purple check': color.purple }, MIN.body),
  // Focus: indigo on its tile, the ring there, and the earlier days' bars on a card.
  ...pairs({ indigo: color.indigo }, { 'indigo tile': tile.indigo }, MIN.body),
  ...pairs({ 'dim indigo': color.indigoDim }, { base: color.base, surface: color.surface }, MIN.edge),
  // The briefing's water chip: a blue ring, drop and figure on the health tile.
  ...pairs({ blue: color.blue }, { 'green tile': tile.green }, MIN.body),
  ...Object.entries(dayTint).flatMap(([name, { accent, background }]) =>
    pairs({ accent }, { [`${name} tint`]: background }, MIN.body),
  ),
  // The quieter bars of the spending chart, on the money tile.
  ...pairs({ 'dim pink': color.pinkDim }, { 'pink tile': tile.pink }, MIN.edge),
  // The donut's slices and the category rings, on the page and on a card.
  ...pairs(
    Object.fromEntries(chart.palette.map((value, index) => [`slice ${index + 1}`, value])),
    { base: color.base, surface: color.surface },
    MIN.edge,
  ),
  // The quieter bars of the six-month chart, on the page.
  ...pairs({ 'dim pink': color.pinkDim }, { base: color.base }, MIN.edge),
  // The spend calendar's day numbers: cream on the faint steps, dark on the strong ones.
  ...chart.heat.flatMap((alpha, index) =>
    index + 1 < chart.heatDarkFrom
      ? pairs({ text: color.text }, { [`heat step ${index + 1}`]: blend(color.pink, color.base, alpha) }, MIN.body)
      : pairs({ base: color.base }, { [`heat step ${index + 1}`]: blend(color.pink, color.base, alpha) }, MIN.body),
  ),
  // Words and icons on the main button, the send circle and the selected tab; on a chosen chip.
  ...pairs({ onGold: color.onGold }, { gold: color.gold }, MIN.body),
  ...pairs({ base: color.base }, { 'selected chip': color.text }, MIN.body),
  // The thumb of a switch that is off, on its track (on, it is onGold on gold).
  ...pairs({ 'switch thumb': color.text }, { 'switch track': color.edge }, MIN.edge),
  // The tick in a finished task's blue circle.
  ...pairs({ base: color.base }, { 'blue check': color.blue }, MIN.edge),
  // The tab face's dark backing on the gold pill.
  ...pairs({ 'tab face backing': color.onGold }, { gold: color.gold }, MIN.edge),
  // Settings' cards hold outlined buttons, inputs and switches.
  ...pairs({ edge: color.edge }, { 'news card': tint.news.fill }, MIN.edge),
  // Control edges, the filled shapes of the buttons, pill and chips, and the proposal's outline.
  // The focus outline is gold too.
  ...pairs(
    {
      edge: color.edge,
      'gold button': color.gold,
      'selected chip': color.text,
      'gold border': color.goldBorder,
    },
    surfaces,
    MIN.edge,
  ),
];
