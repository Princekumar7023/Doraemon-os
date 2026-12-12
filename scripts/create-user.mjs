#!/usr/bin/env node
// Creates a Doraemon account with the Supabase Auth admin API (public signup is disabled).
//
// Usage (PowerShell):
//   $env:SUPABASE_URL = "http://127.0.0.1:54321"          # or https://<ref>.supabase.co
//   $env:SUPABASE_SERVICE_ROLE_KEY = "<service role / secret key>"
//   node scripts/create-user.mjs <email> [password]
//
// If the password is not given it is asked for (hidden), or read from $env:CREATE_USER_PASSWORD.
// Prefer the prompt: a password on the command line ends up in shell history.
// The service-role key is read from the environment only. Never put it in a file in this repo.

import { stdin, stdout, stderr, argv, env, exit } from 'node:process';

const MIN_PASSWORD_LENGTH = 8;

function fail(message, code = 1) {
  stderr.write(`create-user: ${message}\n`);
  exit(code);
}

function usage() {
  stdout.write(
    'Usage: node scripts/create-user.mjs <email> [password]\n' +
      'Env:   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (required), CREATE_USER_PASSWORD (optional)\n',
  );
}

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY) {
      reject(new Error('no terminal to prompt for a password; pass it or set CREATE_USER_PASSWORD'));
      return;
    }
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          stdout.write('\n');
          exit(130);
        }
        if (ch === '\u007f' || ch === '\b') {
          value = value.slice(0, -1);
        } else {
          value += ch;
        }
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  const args = argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    usage();
    return;
  }
  if (args.length < 1 || args.length > 2) {
    usage();
    exit(2);
  }

  const email = args[0].trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(`not a valid email: ${email}`, 2);

  const url = (env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const key = (env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!url) fail('SUPABASE_URL is not set');
  if (!key) fail('SUPABASE_SERVICE_ROLE_KEY is not set');
  let target;
  try {
    target = new URL(url);
  } catch {
    fail(`SUPABASE_URL is not a URL: ${url}`);
  }
  const isLocal = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(target.hostname);
  if (target.protocol !== 'https:' && !isLocal) fail('SUPABASE_URL must use https for a remote project');

  let password = args[1] ?? env.CREATE_USER_PASSWORD;
  if (args[1]) stderr.write('create-user: warning: the password on the command line may be kept in shell history\n');
  if (!password) {
    try {
      password = await readHidden('Password: ');
      const again = await readHidden('Repeat password: ');
      if (password !== again) fail('passwords do not match', 2);
    } catch (e) {
      fail(e.message, 2);
    }
  }
  if (password.length < MIN_PASSWORD_LENGTH) fail(`password must be at least ${MIN_PASSWORD_LENGTH} characters`, 2);

  const headers = { apikey: key, 'Content-Type': 'application/json' };
  // Legacy service-role keys are JWTs and go in Authorization too; new sb_secret_ keys go in apikey only.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

  let res;
  try {
    res = await fetch(`${url}/auth/v1/admin/users`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
  } catch (e) {
    fail(`could not reach ${target.origin}: ${e.cause?.code ?? e.message}`);
  }

  const text = await res.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { msg: text.slice(0, 200) };
  }

  if (!res.ok) {
    const reason = body.error_code ?? body.code ?? body.error ?? res.status;
    const detail = body.msg ?? body.message ?? body.error_description ?? '';
    fail(`failed (${res.status} ${reason}) ${detail}`.trim());
  }

  stdout.write(`Created user ${body.email ?? email} (id ${body.id}) on ${target.origin}\n`);
}

main();
