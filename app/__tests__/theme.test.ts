import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { CONTRAST_PAIRS, contrastRatio, MIN } from '@/theme/contrast';
import { dayPartIST } from '@/theme/dayPart';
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
    // The figures printed on the colour sheet.
    expect(contrastRatio(color.text, color.base)).toBeCloseTo(15.9, 1);
    expect(contrastRatio(color.edge, color.base)).toBeCloseTo(3.95, 2);
  });

  it('asks 4.5 of body text and 3 of large text and control edges', () => {
    expect(MIN).toEqual({ body: 4.5, large: 3, edge: 3 });
  });

  it.each(CONTRAST_PAIRS.map((pair) => [pair.name, pair] as const))('%s', (_name, pair) => {
    expect(contrastRatio(pair.fg, pair.bg)).toBeGreaterThanOrEqual(pair.min);
  });

  it('covers every colour, tile and tint in the theme', () => {
    const measured = new Set(CONTRAST_PAIRS.flatMap((pair) => [pair.fg, pair.bg]));
    // Decoration only: the line under rows, and the side of the yellow button.
    const decoration: string[] = [color.divider, color.yellowEdge];
    const used = [
      ...Object.values(color).filter((value) => !decoration.includes(value)),
      ...Object.values(tile),
      ...Object.values(dayTint).flatMap((tint) => [tint.background, tint.accent]),
    ];
    expect(used.filter((value) => !measured.has(value))).toEqual([]);
  });

  it('is the reason sheets get their own, lighter edge', () => {
    expect(contrastRatio(color.edge, color.top)).toBeLessThan(MIN.edge);
  });
});

describe('theme', () => {
  it('keeps the shapes, springs and touch size of the brand sheets', () => {
    expect([radius.tile, radius.button, radius.input]).toEqual([28, 18, 16]);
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

  it('has no gradients, blur, glass or glow', () => {
    expect(offenders(/expo-linear-gradient|react-native-linear-gradient|expo-blur|expo-glass-effect|shadowColor|shadowRadius|textShadow|boxShadow|elevation:/)).toEqual([]);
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
