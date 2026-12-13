/** What the cloud build reads, and what only an installed APK shows: eas.json and app.json. */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { color } from '@/theme/theme';

import { decodePng } from '../test-utils/png';

const appRoot = resolve(__dirname, '..');
const read = (path: string) => readFileSync(resolve(appRoot, path), 'utf8');
const easText = () => read('eas.json');
const eas = () => JSON.parse(easText());
const expo = () => JSON.parse(read('app.json')).expo;

const notifications = () =>
  expo().plugins.find(
    (plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-notifications',
  )[1];

describe('the preview build', () => {
  it('is an APK for internal distribution, not an AAB', () => {
    expect(eas().build.preview.distribution).toBe('internal');
    expect(eas().build.preview.android.buildType).toBe('apk');
  });

  it('takes the Supabase values from the EAS preview environment', () => {
    expect(eas().build.preview.environment).toBe('preview');
    expect(eas().build.preview.env).toBeUndefined();
  });

  it.each(['eas.json', 'app.json'])('%s holds no key or project address', (file) => {
    expect(read(file)).not.toMatch(
      /service_role|GROQ|sb_secret_|sb_publishable_|supabase\.co|eyJ[\w-]{10,}/i,
    );
  });

  it('takes its version numbers from app.json', () => {
    expect(eas().cli.appVersionSource).toBe('local');
    expect(expo().version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(Number.isInteger(expo().android.versionCode)).toBe(true);
    expect(expo().android.versionCode).toBeGreaterThanOrEqual(1);
  });

  it('knows its EAS project', () => {
    expect(expo().extra.eas.projectId).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('reminders on time', () => {
  // Without one of these, Android 12 and later delivers every reminder when it likes.
  // USE_EXACT_ALARM is Android 13 and later; SCHEDULE_EXACT_ALARM covers 12.
  it('may set exact alarms without asking', () => {
    expect(expo().android.permissions).toEqual(
      expect.arrayContaining([
        'android.permission.SCHEDULE_EXACT_ALARM',
        'android.permission.USE_EXACT_ALARM',
      ]),
    );
  });
});

describe('notification icon', () => {
  it('is tinted with the accent colour', () => {
    expect(notifications().color).toBe(color.gold);
  });

  // Android draws only the alpha of a status-bar icon: a picture with colour or with no
  // transparency shows as a plain square.
  it('is a 96 px white shape on a clear background', () => {
    expect(existsSync(resolve(appRoot, notifications().icon))).toBe(true);
    const { width, height, pixels } = decodePng(resolve(appRoot, notifications().icon));
    expect([width, height]).toEqual([96, 96]);
    const visible = pixels.filter(([, , , alpha]) => alpha > 0);
    expect(visible.filter(([r, g, b]) => r !== 255 || g !== 255 || b !== 255)).toHaveLength(0);
    expect(visible.length).toBeGreaterThan(96 * 96 * 0.2);
    expect(visible.length).toBeLessThan(96 * 96 * 0.75);
    for (const corner of [0, 95, 96 * 95, 96 * 96 - 1]) expect(pixels[corner][3]).toBe(0);
  });
});
