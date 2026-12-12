import * as SecureStore from 'expo-secure-store';

import { secureStorage } from '@/lib/secure-storage';

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const bytes = (s: string) => new TextEncoder().encode(s).length;

beforeEach(() => {
  store.clear();
  jest.clearAllMocks();
});

it('returns null for a key that was never set', async () => {
  expect(await secureStorage.get('missing')).toBeNull();
});

it('round-trips a short value in a single entry', async () => {
  await secureStorage.set('k', 'hello');
  expect(await secureStorage.get('k')).toBe('hello');
  expect([...store.keys()]).toEqual(['k']);
});

it('splits a large multi-byte value into entries of at most 2000 bytes', async () => {
  // 1, 2, 3 and 4 byte characters, so a naive split by length or mid-surrogate would fail.
  const value = 'aé₹😀'.repeat(900);
  await secureStorage.set('k', value);

  expect(store.size).toBeGreaterThan(2);
  for (const part of store.values()) expect(bytes(part)).toBeLessThanOrEqual(2000);
  expect(await secureStorage.get('k')).toBe(value);
});

it('leaves no old chunks behind when a value is replaced or removed', async () => {
  await secureStorage.set('k', 'x'.repeat(9000));
  await secureStorage.set('k', 'y'.repeat(5000));
  expect(await secureStorage.get('k')).toBe('y'.repeat(5000));
  expect(store.size).toBe(4); // header + 3 chunks

  await secureStorage.set('k', 'short');
  expect([...store.keys()]).toEqual(['k']);

  await secureStorage.set('k', 'z'.repeat(5000));
  await secureStorage.remove('k');
  expect(store.size).toBe(0);
});

it('keeps the previous value if a write is interrupted half way', async () => {
  const before = 'old'.repeat(2000);
  await secureStorage.set('k', before);

  const real = jest.mocked(SecureStore.setItemAsync).getMockImplementation()!;
  jest
    .mocked(SecureStore.setItemAsync)
    .mockImplementationOnce(real)
    .mockImplementationOnce(async () => {
      throw new Error('app killed');
    });
  await expect(secureStorage.set('k', 'new'.repeat(2000))).rejects.toThrow('app killed');

  expect(await secureStorage.get('k')).toBe(before);
});

it('reads a value with a missing chunk as absent instead of returning half of it', async () => {
  await secureStorage.set('k', 'x'.repeat(5000));
  const chunkKey = [...store.keys()].find((key) => key !== 'k')!;
  store.delete(chunkKey);
  expect(await secureStorage.get('k')).toBeNull();
});

it('reads as absent when the keystore cannot decrypt, rather than crashing the app', async () => {
  jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error('decrypt failed'));
  expect(await secureStorage.get('k')).toBeNull();
});

it('applies overlapping writes in order', async () => {
  const first = secureStorage.set('k', 'a'.repeat(5000));
  const second = secureStorage.set('k', 'b'.repeat(3000));
  await Promise.all([first, second]);
  expect(await secureStorage.get('k')).toBe('b'.repeat(3000));
  expect(store.size).toBe(3);
});
