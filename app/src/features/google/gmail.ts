/**
 * Gmail, read-only, straight from the phone: the last 3 days, without Promotions and Social, at
 * most 40, headers and Gmail's own snippet only (never a mail's body). Sensitive mails are dropped
 * here, before anything is sent; mails already sent once are not sent again.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { knownRefs, makeSuggestions, type SourceItem } from '@/features/suggestions/queries';

import { googleGet } from './connection';
import { isSensitiveMail } from './mailFilter';

const API = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
export const MAIL_QUERY = 'newer_than:3d -category:promotions -category:social';
export const MAIL_MAX = 40;
export const SNIPPET_MAX = 300;
/** At most this many mails go to the AI in one go. */
export const SEND_MAX = 10;
export const MAIL_EVERY_MS = 30 * 60 * 1000;
const LAST_KEY = 'gmail-last-sync';
const SEEN_KEY = 'gmail-seen';
const SEEN_KEPT = 500;

export type Mail = { id: string; subject: string; sender: string; snippet: string; received: string };

const cut = (text: string, max: number) => [...text.replace(/\s+/g, ' ').trim()].slice(0, max).join('');

/** "Name <a@b.c>" shows as "Name". */
function senderName(from: string): string {
  const name = /^\s*"?([^"<]+?)"?\s*<[^>]+>\s*$/.exec(from)?.[1];
  return cut(name ?? from, 100);
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
const decode = (text: string) => text.replace(/&(amp|lt|gt|quot|#39);/g, (_, name: string) => ENTITIES[name]);

type ListReply = { messages?: { id?: unknown }[] };
type MessageReply = {
  id?: unknown;
  snippet?: unknown;
  internalDate?: unknown;
  payload?: { headers?: { name?: unknown; value?: unknown }[] };
};

export async function listRecentMail(): Promise<Mail[]> {
  const list = (await googleGet(
    `${API}?maxResults=${MAIL_MAX}&q=${encodeURIComponent(MAIL_QUERY)}`,
  )) as ListReply;
  const ids = (list.messages ?? []).flatMap(({ id }) => (typeof id === 'string' ? [id] : [])).slice(0, MAIL_MAX);
  const mails = await Promise.all(
    ids.map(async (id) => {
      const message = (await googleGet(
        `${API}/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From`,
      )) as MessageReply;
      const header = (name: string) => {
        const found = message.payload?.headers?.find((one) => String(one.name).toLowerCase() === name);
        return typeof found?.value === 'string' ? found.value : '';
      };
      const time = Number(message.internalDate);
      return {
        id,
        subject: cut(header('subject'), 200),
        sender: senderName(header('from')),
        snippet: cut(decode(typeof message.snippet === 'string' ? message.snippet : ''), SNIPPET_MAX),
        received: Number.isFinite(time) ? new Date(time).toISOString() : '',
      };
    }),
  );
  return mails;
}

/** The mails that may go to the AI: not sensitive, not seen before, newest first, at most SEND_MAX. */
export function mailToSend(mails: Mail[], seen: ReadonlySet<string>): Mail[] {
  return mails
    .filter((mail) => !seen.has(mail.id) && !isSensitiveMail(mail))
    .sort((a, b) => (a.received < b.received ? 1 : -1))
    .slice(0, SEND_MAX);
}

export const gmailLink = (id: string) => `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(id)}`;

export function mailItem(mail: Mail): SourceItem {
  return {
    ref: mail.id,
    source: 'mail',
    subject: mail.subject,
    sender: mail.sender,
    snippet: mail.snippet,
    received: mail.received,
    resource: { label: mail.sender || 'Gmail', url: gmailLink(mail.id) },
  };
}

async function readSeen(): Promise<string[]> {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(SEEN_KEY)) ?? '[]');
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export type MailSync = 'skipped' | 'done';

/**
 * Reads new mail and turns what needs doing into suggestions, at most once per 30 minutes.
 * Throws GoogleExpiredError when Google wants a new login, and an AI error when the AI fails (the
 * mails are then tried again next time).
 */
export async function syncMail(today: string, now: number = Date.now()): Promise<MailSync> {
  const last = Number(await AsyncStorage.getItem(LAST_KEY));
  if (Number.isFinite(last) && last > 0 && now - last < MAIL_EVERY_MS) return 'skipped';
  await AsyncStorage.setItem(LAST_KEY, String(now));

  const mails = await listRecentMail();
  const seenList = await readSeen();
  const known = await knownRefs('mail', mails.map((mail) => mail.id));
  const toSend = mailToSend(mails, new Set([...seenList, ...known]));
  if (toSend.length > 0) await makeSuggestions(toSend.map(mailItem), today);
  // Sent once (card or not) and held back for being sensitive: neither is looked at again.
  const held = mails.filter((mail) => isSensitiveMail(mail)).map((mail) => mail.id);
  const seen = [...new Set([...toSend.map((mail) => mail.id), ...held, ...seenList])].slice(0, SEEN_KEPT);
  await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  return 'done';
}

/** For pull to refresh in tests and after a reconnect. */
export async function forgetMailSync(): Promise<void> {
  await AsyncStorage.removeItem(LAST_KEY);
}
