import * as SecureStore from 'expo-secure-store';

// Values are encrypted by the Android Keystore. Large ones (a Supabase session is several KB)
// are split, because the platform can reject big entries.
const MAX_BYTES = 2000;
const HEADER = /^__chunked__:(\d):(\d+)$/;

type Chunks = { generation: number; count: number };

const chunkKey = (key: string, generation: number, index: number) => `${key}.${generation}.${index}`;

function parseHeader(raw: string | null): Chunks | null {
  const match = raw?.match(HEADER);
  return match ? { generation: Number(match[1]), count: Number(match[2]) } : null;
}

function utf8Bytes(character: string): number {
  const code = character.codePointAt(0)!;
  if (code < 0x80) return 1;
  if (code < 0x800) return 2;
  return code < 0x10000 ? 3 : 4;
}

function split(value: string): string[] {
  const chunks: string[] = [];
  let chunk = '';
  let size = 0;
  // for..of walks whole code points, so an emoji is never cut in half.
  for (const character of value) {
    const bytes = utf8Bytes(character);
    if (size + bytes > MAX_BYTES) {
      chunks.push(chunk);
      chunk = '';
      size = 0;
    }
    chunk += character;
    size += bytes;
  }
  chunks.push(chunk);
  return chunks;
}

async function deleteChunks(key: string, chunks: Chunks | null) {
  for (let i = 0; i < (chunks?.count ?? 0); i++) {
    await SecureStore.deleteItemAsync(chunkKey(key, chunks!.generation, i));
  }
}

async function read(key: string): Promise<string | null> {
  const raw = await SecureStore.getItemAsync(key);
  const header = parseHeader(raw);
  if (!header) return raw;
  let value = '';
  for (let i = 0; i < header.count; i++) {
    const chunk = await SecureStore.getItemAsync(chunkKey(key, header.generation, i));
    if (chunk === null) return null;
    value += chunk;
  }
  return value;
}

async function write(key: string, value: string) {
  const previous = parseHeader(await SecureStore.getItemAsync(key));
  const chunks = split(value);
  if (chunks.length === 1) {
    await SecureStore.setItemAsync(key, value);
  } else {
    // New chunks go under new names and the header is written last, so if the app is killed
    // part way the previous value is still intact.
    const generation = previous?.generation === 0 ? 1 : 0;
    for (let i = 0; i < chunks.length; i++) {
      await SecureStore.setItemAsync(chunkKey(key, generation, i), chunks[i]);
    }
    await SecureStore.setItemAsync(key, `__chunked__:${generation}:${chunks.length}`);
  }
  await deleteChunks(key, previous);
}

async function erase(key: string) {
  const previous = parseHeader(await SecureStore.getItemAsync(key));
  await SecureStore.deleteItemAsync(key);
  await deleteChunks(key, previous);
}

// One operation at a time, so overlapping writes cannot mix their chunks.
let tail: Promise<unknown> = Promise.resolve();

function inOrder<T>(operation: () => Promise<T>): Promise<T> {
  const result = tail.then(operation);
  tail = result.catch(() => {});
  return result;
}

export const secureStorage = {
  /** Null when absent or unreadable (e.g. the Keystore key was lost after a restore). */
  get: (key: string) => inOrder(() => read(key)).catch(() => null),
  set: (key: string, value: string) => inOrder(() => write(key, value)),
  remove: (key: string) => inOrder(() => erase(key)),
};
