/** The native splash (built by prebuild from app.json) against what the app draws after it. */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { color, size } from '@/theme/theme';

import { decodePng } from '../test-utils/png';

const appRoot = resolve(__dirname, '..');
const expo = JSON.parse(readFileSync(resolve(appRoot, 'app.json'), 'utf8')).expo;
const splash = expo.plugins.find(
  (plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen',
)[1];

function alphaAbove(path: string, threshold: number) {
  const { width, height, pixels } = decodePng(resolve(appRoot, path));
  const points = pixels.flatMap(([, , , alpha], at): [number, number][] =>
    alpha > threshold ? [[at % width, Math.floor(at / width)]] : [],
  );
  return { width, height, points };
}

describe('native splash', () => {
  it('is the page colour, so nothing changes colour on the way in', () => {
    expect(splash.backgroundColor).toBe(color.base);
    expect(expo.backgroundColor).toBe(color.base);
    expect(splash.dark).toBeUndefined();
  });

  it('shows the robot the app draws next, at the same size', () => {
    expect(splash.image).toBe('./assets/mascot/happy.png');
    expect(splash.imageWidth).toBe(size.splashMascot);
    const mascot = readFileSync(resolve(appRoot, 'src/components/ui/Mascot.tsx'), 'utf8');
    expect(mascot).toMatch(/found\.happy = require\('..\/..\/..\/assets\/mascot\/happy\.png'\)/);
  });

  it('keeps the whole robot inside the 192 dp circle Android 12 shows', () => {
    const { width, height, points } = alphaAbove(splash.image, 16);
    expect(width).toBe(height);
    // Corners are clear: a transparent picture, not a square on the splash.
    expect(points.length).toBeLessThan(width * height * 0.8);
    const farthest = points.reduce(
      (most, [x, y]) => Math.max(most, Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2)),
      0,
    );
    expect((farthest / width) * splash.imageWidth).toBeLessThanOrEqual(192 / 2);
  });
});

describe('app icon', () => {
  it.each([expo.icon, expo.android.adaptiveIcon.foregroundImage])('%s is a 1024 px square', (path) => {
    expect(existsSync(resolve(appRoot, path))).toBe(true);
    expect(decodePng(resolve(appRoot, path))).toMatchObject({ width: 1024, height: 1024 });
  });
});
