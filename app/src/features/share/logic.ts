/**
 * Text or a link shared into Doraemon from another app, as one suggestion item. Nothing is fetched
 * from a shared link; the text goes to the AI (4000 characters at most) and is never stored.
 */
import type { SourceItem } from '@/features/suggestions/queries';
import type { Suggestion } from '@/features/suggestions/validators';

export const SHARE_MAX = 4000;

/** A short, stable id for what was shared: sharing the same thing twice finds the same card. */
export function shareRef(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `share-${hash.toString(16).padStart(8, '0')}-${text.length}`;
}

const URL_ONLY = /^https?:\/\/\S+$/i;

function httpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export type Shared = { item: SourceItem; text: string; linkOnly: boolean };

/** What was shared, made into an item; null when there is nothing usable (no text, only files). */
export function sharedItem(text: string | null | undefined, webUrl: string | null | undefined, now: Date = new Date()): Shared | null {
  const cleaned = [...(text ?? '').replaceAll('\u0000', '').trim()].slice(0, SHARE_MAX).join('').trim();
  const link = httpUrl(webUrl) ?? (URL_ONLY.test(cleaned) ? httpUrl(cleaned) : null);
  const body = cleaned || link || '';
  if (!body) return null;
  const linkOnly = Boolean(link) && (!cleaned || URL_ONLY.test(cleaned));
  const host = link ? new URL(link).hostname.replace(/^www\./, '') : '';
  return {
    text: body,
    linkOnly,
    item: {
      ref: shareRef(body),
      source: 'share',
      subject: linkOnly ? `Link: ${host}` : 'Share kiya hua text',
      sender: '',
      snippet: body,
      received: now.toISOString(),
      // The link is kept so the card can open it; a plain text is not kept anywhere.
      resource: link ? { label: host, url: link } : { label: 'Share kiya hua text' },
    },
  };
}

/** The user chose to share it, so there is always a card: this one when the AI saw nothing to do. */
export function plainShareCard(shared: Shared, id: string): Suggestion {
  return {
    id,
    source_kind: 'share',
    source_ref: shared.item.ref,
    title: shared.linkOnly ? 'Share kiya hua link dekho' : 'Share kiya hua text dekho',
    why: 'Tumne share kiya; AI ko isme koi deadline nahi dikhi.',
    noticed_at: shared.item.received,
    steps: [],
    facts: [],
    resource: shared.item.resource,
    starts_on: null,
    ends_on: null,
    status: 'new',
  };
}
