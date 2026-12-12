// Entry point for the `ai` Edge Function: wires real dependencies into handler.ts.
// The Groq key comes from the GROQ_API_KEY secret (supabase secrets set) and is read per request.
// No service-role key is used: the quota functions run as the calling user, so auth.uid() is theirs.

import { createClient } from 'npm:@supabase/supabase-js@2';

import { groqJson } from '../_shared/groq.ts';
import { handle } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';

function publicKey(): string {
  const legacy = Deno.env.get('SUPABASE_ANON_KEY');
  if (legacy) return legacy;
  try {
    return JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}').default ?? '';
  } catch {
    return '';
  }
}

/** A Supabase client acting as the caller: PostgREST sees their JWT, so RLS and auth.uid() apply. */
function asUser(jwt: string) {
  return createClient(SUPABASE_URL, publicKey(), {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

Deno.serve((req) =>
  handle(req, {
    async getUserId(jwt) {
      // Checked by Supabase Auth itself (signature, expiry, signed-out sessions).
      const { data, error } = await asUser(jwt).auth.getUser(jwt);
      return error || !data.user ? null : data.user.id;
    },
    async consumeQuota(jwt) {
      const { data, error } = await asUser(jwt).rpc('consume_ai_quota');
      if (error) throw new Error('consume_ai_quota failed');
      return data === true;
    },
    async refundQuota(jwt) {
      const { error } = await asUser(jwt).rpc('refund_ai_quota');
      if (error) throw new Error('refund_ai_quota failed');
    },
    groq: (messages, temperature) =>
      groqJson(messages, { apiKey: Deno.env.get('GROQ_API_KEY') ?? '', fetch, temperature }),
  })
);
