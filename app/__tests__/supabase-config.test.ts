// A build made without the two public values must still start, so the app can say what is wrong.
const load = (url?: string, key?: string): typeof import('@/lib/supabase') => {
  const set = (name: string, value?: string) => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  };
  set('EXPO_PUBLIC_SUPABASE_URL', url);
  set('EXPO_PUBLIC_SUPABASE_ANON_KEY', key);
  let loaded!: typeof import('@/lib/supabase');
  jest.isolateModules(() => {
    loaded = require('@/lib/supabase');
  });
  loaded.supabase.auth.stopAutoRefresh();
  return loaded;
};

it.each([
  ['both are missing', undefined, undefined],
  ['both are empty, as in .env.example', '', ''],
  ['the URL is not a URL', 'my-project', 'sb_publishable_dummy'],
  ['the key is missing', 'https://dummy.supabase.invalid', ''],
])('does not throw when %s', (_case, url, key) => {
  expect(load(url, key).isSupabaseConfigured).toBe(false);
});

it('is configured when both are present', () => {
  expect(load('https://dummy.supabase.invalid', 'sb_publishable_dummy').isSupabaseConfigured).toBe(true);
});
