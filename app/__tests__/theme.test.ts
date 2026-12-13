import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';

import { CONTRAST_PAIRS, contrastRatio, MIN } from '@/theme/contrast';
import { dayPartIST } from '@/theme/dayPart';
import * as theme from '@/theme/theme';
import { color, dayTint, motion, radius, size, tile } from '@/theme/theme';

const appRoot = resolve(__dirname, '..');

/** Every source file of the app, as [path, text]. */
function sources(folder: string): [string, string][] {
  return readdirSync(join(appRoot, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return sources(path);
    return /\.(tsx?|css)$/.test(entry.name)
      ? [[path, readFileSync(join(appRoot, path), 'utf8')] as [string, string]]
      : [];
  });
}
const SOURCES = [...sources('app'), ...sources('src')];
const offenders = (pattern: RegExp, except: string[] = []) =>
  SOURCES.filter(([path, text]) => !except.includes(path) && pattern.test(text)).map(([path]) => path);

describe('contrast', () => {
  it('measures like WCAG does', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio(color.base, color.base)).toBe(1);
    expect(contrastRatio(color.text, color.base)).toBeCloseTo(17.8, 0);
  });

  it('asks 4.5 of body text and 3 of large text and control edges', () => {
    expect(MIN).toEqual({ body: 4.5, large: 3, edge: 3 });
  });

  it.each(CONTRAST_PAIRS.map((pair) => [pair.name, pair] as const))('%s', (_name, pair) => {
    expect(contrastRatio(pair.fg, pair.bg)).toBeGreaterThanOrEqual(pair.min);
  });

  it('measures text and control edges on every surface', () => {
    const measured = new Set(CONTRAST_PAIRS.map((pair) => `${pair.fg} ${pair.bg}`));
    const surfaces = [color.base, color.surface, color.raised];
    const texts = [color.text, color.text2, color.gold, color.blue, color.pink, color.green, color.yellow];
    const missing = surfaces.flatMap((bg) =>
      [...texts, color.edge].filter((fg) => !measured.has(`${fg} ${bg}`)).map((fg) => `${fg} ${bg}`),
    );
    expect(missing).toEqual([]);
  });

  it('covers every colour, tile and tint in the theme', () => {
    const measured = new Set(CONTRAST_PAIRS.flatMap((pair) => [pair.fg, pair.bg]));
    // Decoration only: the 1px line around cards and rows, and the two colours the orb is painted with.
    const decoration: string[] = [color.border, color.orbDeep, color.orbHighlight];
    const used = [
      ...Object.values(color).filter((value) => !decoration.includes(value)),
      ...Object.values(tile),
      ...Object.values(dayTint).flatMap((tint) => [tint.background, tint.accent]),
    ];
    expect(used.filter((value) => !measured.has(value))).toEqual([]);
  });
});

describe('the look: near-black, matte, one warm gold', () => {
  it('keeps the brief: base, gold, the shapes asked for', () => {
    expect(color.base).toBe('#07080C');
    expect(color.gold).toBe('#F5B83D');
    expect([radius.card, radius.composer, radius.button]).toEqual([24, 28, 18]);
    expect(size.send).toBeGreaterThanOrEqual(size.touch);
  });

  it('keeps the category colours', () => {
    expect([color.blue, color.pink, color.green, color.yellow]).toEqual([
      '#86B6FF',
      '#FF93B7',
      '#74DDA9',
      '#FFD257',
    ]);
  });

  it.each(['blue', 'pink', 'green', 'yellow'] as const)('gives %s a dark tile that reads on the base', (name) => {
    // Visibly lifted from the page, and still dark enough for its accent and cream text.
    expect(contrastRatio(tile[name], color.base)).toBeGreaterThanOrEqual(1.2);
    expect(contrastRatio(tile[name], color.base)).toBeLessThan(2);
  });

  it('has one colour set: the old one is gone', () => {
    expect(theme).not.toHaveProperty('v2');
    const old = ['#12162B', '#1A1F3B', '#232949', '#2D3459', '#858DB8', '#A87A1E', '#B5B9FF'];
    const values: string[] = [...Object.values(color), ...Object.values(tile)];
    expect(values.filter((value) => old.includes(value))).toEqual([]);
  });
});

describe('theme', () => {
  it('keeps the shapes, springs and touch size', () => {
    expect([radius.card, radius.button, radius.input]).toEqual([24, 18, 16]);
    expect(motion.spring.fast).toMatchObject({ stiffness: 400, damping: 30 });
    expect(motion.spring.standard).toMatchObject({ stiffness: 250, damping: 26 });
    expect(motion.stagger.max).toBe(6);
    expect(size.touch).toBeGreaterThanOrEqual(48);
  });

  it('does not animate under test', () => {
    expect(motion.enabled).toBe(false);
  });

  it.each([
    ['04:59', 'raat'],
    ['05:00', 'subah'],
    ['10:59', 'subah'],
    ['11:00', 'dopahar'],
    ['15:59', 'dopahar'],
    ['16:00', 'shaam'],
    ['18:59', 'shaam'],
    ['19:00', 'raat'],
    ['00:30', 'raat'],
  ])('at %s in India it is %s', (time, part) => {
    expect(dayPartIST(new Date(`2026-12-12T${time}:00+05:30`))).toBe(part);
  });
});

/** The alpha values of an 8-bit RGBA PNG, row by row. */
function alphaRows(path: string): number[][] {
  const file = readFileSync(join(appRoot, path));
  const [width, height] = [file.readUInt32BE(16), file.readUInt32BE(20)];
  expect([file[24], file[25], file[28]]).toEqual([8, 6, 0]);
  const parts: Buffer[] = [];
  for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at)) {
    if (file.toString('latin1', at + 4, at + 8) === 'IDAT') {
      parts.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)));
    }
  }
  const data = inflateSync(Buffer.concat(parts));
  const stride = width * 4;
  const rows: number[][] = [];
  let above: number[] = new Array(stride).fill(0);
  for (let y = 0; y < height; y += 1) {
    const filter = data[y * (stride + 1)];
    const row: number[] = [];
    for (let x = 0; x < stride; x += 1) {
      const left = x >= 4 ? row[x - 4] : 0;
      const up = above[x];
      const corner = x >= 4 ? above[x - 4] : 0;
      const guess = left + up - corner;
      const near = [left, up, corner].sort((a, b) => Math.abs(guess - a) - Math.abs(guess - b));
      // Paeth takes the neighbour nearest the guess, preferring left, then up.
      const paeth = [left, up, corner].find((v) => Math.abs(guess - v) === Math.abs(guess - near[0]))!;
      const add = [0, left, up, (left + up) >> 1, paeth][filter];
      row.push((data[y * (stride + 1) + 1 + x] + add) & 255);
    }
    above = row;
    rows.push(row.filter((_, x) => x % 4 === 3));
  }
  return rows;
}

describe('the unselected Assistant tab picture', () => {
  it('is cut off on no side: every edge of it is clear', () => {
    const rows = alphaRows('assets/mascot/tab-face-idle.png');
    const edges = [...rows[0], ...rows[rows.length - 1], ...rows.map((r) => r[0]), ...rows.map((r) => r[r.length - 1])];
    expect(Math.max(...edges)).toBe(0);
    // And it is not simply empty.
    expect(Math.max(...rows[Math.floor(rows.length / 2)])).toBe(255);
  });
});

describe('the banned list (docs/design/ui-style-guide.md)', () => {
  it('finds the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(40);
  });

  it('writes colours only in the theme file', () => {
    expect(offenders(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(|['"](white|black|gr[ae]y)['"]/i, ['src/theme/theme.ts'])).toEqual([]);
  });

  it('styles from the theme, not from utility classes', () => {
    expect(offenders(/\b(className|contentContainerClassName)=/)).toEqual([]);
  });

  // Android 12 draws its ripple with a speckled sparkle. A press is a flat tint instead.
  it('has no Android ripple', () => {
    expect(offenders(/android_ripple|TouchableNativeFeedback/)).toEqual([]);
  });

  it('has no blur, glass or shadows', () => {
    expect(offenders(/expo-blur|expo-glass-effect|shadowColor|shadowRadius|textShadow|boxShadow|elevation:/)).toEqual([]);
  });

  it('has gradients only in the orb and the glow component', () => {
    expect(
      offenders(/RadialGradient|LinearGradient|expo-linear-gradient|react-native-linear-gradient/, [
        'src/features/assistant/Orb.tsx',
        'src/components/ui/Glow.tsx',
      ]),
    ).toEqual([]);
  });

  it('glows only behind the orb and a main button', () => {
    expect(
      offenders(/<Glow\b/, [
        'src/features/assistant/Orb.tsx',
        'src/components/ui/Button.tsx',
        // Its Send circle is that screen's main button while something is typed.
        'src/features/assistant/AssistantScreen.tsx',
      ]),
    ).toEqual([]);
  });

  it('uses no other typeface, no other icon set and no emoji', () => {
    expect(offenders(/Inter_|Space ?Grotesk|@expo\/vector-icons|expo-symbols|lucide/i)).toEqual([]);
    expect(offenders(/\p{Extended_Pictographic}/u)).toEqual([]);
  });

  it('never turns the phone font size setting off', () => {
    expect(offenders(/allowFontScaling=\{false\}/)).toEqual([]);
  });

  it('spins nothing while loading', () => {
    expect(offenders(/ActivityIndicator/)).toEqual([]);
  });
});
