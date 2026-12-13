import { color, dayTint, tile, v2 } from './theme';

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

const surfaces = { base: color.base, raised: color.raised, higher: color.higher, top: color.top };
const accents = {
  yellow: color.yellow,
  pink: color.pink,
  blue: color.blue,
  green: color.green,
  indigo: color.indigo,
};

const pairs = (
  fgs: Record<string, string>,
  bgs: Record<string, string>,
  min: number,
): Pair[] =>
  Object.entries(fgs).flatMap(([fgName, fg]) =>
    Object.entries(bgs).map(([bgName, bg]) => ({ name: `${fgName} on ${bgName}`, fg, bg, min })),
  );

/** Every text/background and edge/surface combination the app is allowed to use. */
export const CONTRAST_PAIRS: Pair[] = [
  // Cream and secondary text on anything.
  ...pairs(
    { text: color.text, text2: color.text2 },
    {
      ...surfaces,
      'pink tile': tile.pink,
      'blue tile': tile.blue,
      'green tile': tile.green,
      'yellow tile': tile.yellow,
      'subah tint': dayTint.subah.background,
      'dopahar tint': dayTint.dopahar.background,
      'shaam tint': dayTint.shaam.background,
      'raat tint': dayTint.raat.background,
    },
    MIN.body,
  ),
  // Accent text on the surfaces.
  ...pairs(accents, surfaces, MIN.body),
  // Accent text on its own tile and tint.
  ...pairs({ pink: color.pink }, { 'pink tile': tile.pink }, MIN.body),
  ...pairs({ blue: color.blue }, { 'blue tile': tile.blue }, MIN.body),
  ...pairs({ green: color.green }, { 'green tile': tile.green }, MIN.body),
  ...pairs({ yellow: color.yellow }, { 'yellow tile': tile.yellow }, MIN.body),
  ...Object.entries(dayTint).flatMap(([name, { accent, background }]) =>
    pairs({ accent }, { [`${name} tint`]: background }, MIN.body),
  ),
  // The main button, the selected tab pill and a selected chip.
  ...pairs({ onYellow: color.onYellow }, { yellow: color.yellow }, MIN.body),
  ...pairs({ base: color.base }, { 'selected chip': color.text }, MIN.body),
  // Control edges against what surrounds them.
  ...pairs(
    { edge: color.edge },
    { base: color.base, raised: color.raised, higher: color.higher },
    MIN.edge,
  ),
  ...pairs({ edgeOnTop: color.edgeOnTop }, { top: color.top, higher: color.higher }, MIN.edge),
  ...pairs({ 'selected chip': color.text, 'main button': color.yellow }, surfaces, MIN.edge),
];

const v2Surfaces = { 'v2 base': v2.color.base, 'v2 surface': v2.color.surface, 'v2 raised': v2.color.raised };

/** The pilot look (Assistant screen only). Measured the same way, against its own surfaces. */
export const V2_CONTRAST_PAIRS: Pair[] = [
  // Body text, and the gold and category colours used as text or icons.
  ...pairs(
    {
      'v2 text': v2.color.text,
      'v2 text2': v2.color.text2,
      'v2 gold': v2.color.gold,
      'v2 blue': v2.color.blue,
      'v2 pink': v2.color.pink,
      'v2 green': v2.color.green,
      'v2 yellow': v2.color.yellow,
    },
    v2Surfaces,
    MIN.body,
  ),
  // Text on the gold button and the send circle, and on a chosen (cream) choice.
  ...pairs({ 'v2 onGold': v2.color.onGold }, { 'v2 gold': v2.color.gold, 'v2 chosen': v2.color.text }, MIN.body),
  // The tab face's dark backing on the yellow pill (an edge, so 3:1).
  ...pairs({ 'tab face backing': color.onYellow }, { yellow: color.yellow }, MIN.edge),
  // Text and icons on the category tiles of a proposal.
  ...pairs({ 'v2 text': v2.color.text, 'v2 text2': v2.color.text2 }, { 'blue tile': tile.blue, 'pink tile': tile.pink, 'green tile': tile.green, 'yellow tile': tile.yellow }, MIN.body),
  ...pairs({ 'v2 blue': v2.color.blue }, { 'blue tile': tile.blue }, MIN.body),
  ...pairs({ 'v2 pink': v2.color.pink }, { 'pink tile': tile.pink }, MIN.body),
  ...pairs({ 'v2 green': v2.color.green }, { 'green tile': tile.green }, MIN.body),
  ...pairs({ 'v2 yellow': v2.color.yellow }, { 'yellow tile': tile.yellow }, MIN.body),
  // Control edges: the input pill and quiet buttons, the gold button, the card's gold outline.
  ...pairs(
    { 'v2 edge': v2.color.edge, 'v2 gold button': v2.color.gold, 'v2 gold border': v2.color.goldBorder },
    v2Surfaces,
    MIN.edge,
  ),
];
