/** The native splash (built by prebuild from app.json) against what the app draws after it. */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';

import { color, size } from '@/theme/theme';

const appRoot = resolve(__dirname, '..');
const expo = JSON.parse(readFileSync(resolve(appRoot, 'app.json'), 'utf8')).expo;
const splash = expo.plugins.find(
  (plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen',
)[1];

/** Enough of a PNG reader for the 8-bit RGBA art in this project. */
function readPng(path: string) {
  const file = readFileSync(resolve(appRoot, path));
  const width = file.readUInt32BE(16);
  const height = file.readUInt32BE(20);
  const data: Buffer[] = [];
  for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at)) {
    if (file.toString('ascii', at + 4, at + 8) === 'IDAT') {
      data.push(file.subarray(at + 8, at + 8 + file.readUInt32BE(at)));
    }
  }
  return { width, height, depth: file[24], type: file[25], data };
}

function alphaAbove(path: string, threshold: number) {
  const { width, height, depth, type, data } = readPng(path);
  expect([depth, type]).toEqual([8, 6]);
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * 4;
  let previous = new Uint8Array(stride);
  const points: [number, number][] = [];
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = new Uint8Array(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? row[x - 4] : 0;
      const up = previous[x];
      const corner = x >= 4 ? previous[x - 4] : 0;
      if (filter === 1) row[x] += left;
      else if (filter === 2) row[x] += up;
      else if (filter === 3) row[x] += (left + up) >> 1;
      else if (filter === 4) {
        const guess = left + up - corner;
        const [a, b, c] = [left, up, corner].map((value) => Math.abs(guess - value));
        row[x] += a <= b && a <= c ? left : b <= c ? up : corner;
      }
    }
    for (let x = 0; x < width; x++) if (row[x * 4 + 3] > threshold) points.push([x, y]);
    previous = row;
  }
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
    expect(readPng(path)).toMatchObject({ width: 1024, height: 1024 });
  });
});
