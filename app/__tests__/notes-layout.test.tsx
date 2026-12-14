/**
 * The Notes screen on a 360dp phone at the largest font. Jest has no layout engine, so this holds
 * the flex rules that keep things from being squeezed: a ScrollView shrinks by default, and a
 * chip strip that may shrink is cut in half by the list under it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { PropsWithChildren } from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import NotesRoute from '../app/more/notes';
import { createFakeNotesTable } from '../test-utils/fake-notes-table';

// Reanimated's Jest mock has no listeners on a shared value, and the real swipe adds one.
// Patched here rather than with jest.mock: expo-router's testing library mocks it again.
const Reanimated = require('react-native-reanimated');
const plainSharedValue = Reanimated.useSharedValue;
const none = () => {};
Reanimated.useSharedValue = (initial: unknown) =>
  new Proxy(plainSharedValue(initial), {
    get: (target, prop) =>
      prop === 'addListener' || prop === 'removeListener' ? none : Reflect.get(target, prop),
  });

const mockTable = createFakeNotesTable();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockTable.from(name) },
}));

jest.setTimeout(30_000);

const PHONE = { width: 360, height: 640, scale: 3, fontScale: 2 };

let client: QueryClient;
const before = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };

beforeEach(() => {
  mockTable.reset();
  Dimensions.set({ window: PHONE, screen: PHONE });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  // Enough notes and folders that both the list and the strip overflow.
  for (let n = 0; n < 40; n += 1) {
    mockTable.add({ id: `n${n}`, title: `Note number ${n}`, body: 'words '.repeat(30), folder: `Folder ${n % 8}` });
  }
});

afterEach(() => {
  client.clear();
  Dimensions.set(before);
});

async function renderNotes() {
  await renderRouter(
    { index: NotesRoute },
    {
      // As the root layout does: the cards' swipe needs it. These tests draw the real one.
      wrapper: ({ children }: PropsWithChildren) => (
        <GestureHandlerRootView>
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        </GestureHandlerRootView>
      ),
    },
  );
  await waitFor(() => expect(screen.getByTestId('notes-list')).toBeOnTheScreen());
}

const styleOf = (testID: string, prop = 'style') =>
  StyleSheet.flatten(screen.getByTestId(testID).props[prop]) ?? {};

it('never squeezes or clips the folder chips', async () => {
  await renderNotes();

  const strip = styleOf('folder-chips');
  expect(strip.flexGrow).toBe(0);
  expect(strip.flexShrink).toBe(0);
  // Its height is the chips' own, whatever the font size.
  expect(strip.height).toBeUndefined();
  expect(strip.maxHeight).toBeUndefined();
  // One line that scrolls, not several that wrap.
  expect(screen.getByTestId('folder-chips').props.horizontal).toBe(true);
  expect(styleOf('folder-chips', 'contentContainerStyle').flexWrap).toBeUndefined();

  // The list takes what is left, instead of pushing on what is above it.
  expect(styleOf('notes-list').flex).toBe(1);
});

it('keeps the folder strip of quick capture full height too', async () => {
  await renderNotes();
  await fireEvent.press(screen.getByTestId('quick-capture'));
  await waitFor(() => expect(screen.getByTestId('capture-folder-row')).toBeOnTheScreen());

  expect(styleOf('capture-folder-row')).toMatchObject({ flexGrow: 0, flexShrink: 0 });
});

it('has the gesture root that swiping a card needs, at the top of the app', () => {
  const layout = readFileSync(resolve(__dirname, '../app/_layout.tsx'), 'utf8');
  expect(layout).toMatch(/<GestureHandlerRootView[\s\S]*<RootNavigator \/>[\s\S]*<\/GestureHandlerRootView>/);
});

/** Every sideways strip goes through `ChipRow`, so the rule above cannot be forgotten. */
it('has no other sideways ScrollView in the app', () => {
  const root = resolve(__dirname, '..');
  const files = (folder: string): string[] =>
    readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? files(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`],
    );
  const offenders = [...files('app'), ...files('src')].filter(
    (path) =>
      path.endsWith('.tsx') &&
      path !== 'src/components/ui/ChipRow.tsx' &&
      /^\s+horizontal(\s|=|\/|>|$)/m.test(readFileSync(join(root, path), 'utf8')),
  );
  expect(offenders).toEqual([]);
});
