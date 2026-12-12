// In-memory stand-in for the Android Keystore, used automatically by every Jest test.
export const __store = new Map<string, string>();

// Same key rule as the real module, so a bad key fails in tests too.
function check(key: string) {
  if (!/^[\w.-]+$/.test(key)) throw new Error(`Invalid SecureStore key: ${key}`);
}

export const getItemAsync = jest.fn(async (key: string) => {
  check(key);
  return __store.get(key) ?? null;
});

export const setItemAsync = jest.fn(async (key: string, value: string) => {
  check(key);
  __store.set(key, value);
});

export const deleteItemAsync = jest.fn(async (key: string) => {
  check(key);
  __store.delete(key);
});
