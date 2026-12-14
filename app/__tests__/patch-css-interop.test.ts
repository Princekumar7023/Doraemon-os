/** The post-install step that keeps React Native's deprecated ImageBackground from being read. */
import { readFileSync } from 'fs';
import { join } from 'path';

const { patch } = require('../scripts/patch-css-interop') as { patch: (source: string) => string };

const installed = readFileSync(
  join(__dirname, '../node_modules/react-native-css-interop/dist/runtime/components.js'),
  'utf8',
);

it('has taken ImageBackground out of the installed library', () => {
  expect(installed).not.toContain('react_native_1.ImageBackground');
  expect(installed).toContain('react_native_1.FlatList');
});

it('removes only that call, and leaves a library without it alone', () => {
  const call = '(0, api_1.remapProps)(react_native_1.ImageBackground, {\r\n    className: "style",\r\n});\r\n';
  expect(patch(`before;\r\n${call}after;`)).toBe('before;\r\nafter;');
  expect(patch('nothing to do')).toBe('nothing to do');
});
