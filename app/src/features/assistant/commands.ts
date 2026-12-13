/**
 * What the app does itself, without asking the AI: noting something down and starting a new chat.
 * The model used to make a task out of "Note: ..." and to say a new chat had started; neither is
 * left to it now.
 */
import { cut, isGenericTitle, usefulLine } from '@/features/notes/logic';

import { TITLE_MAX, validateAction, type ProposedAction } from './actions';

/** A note this short is its own title. */
const SHORT_NOTE = 80;

// "Note: ...", "note karo ...", "note kar lo ...", "yaad rakhna ki ..." at the start of a message.
// Not "yaad dilana" (that is a reminder, so a task), nor "note karne wala app".
const NOTE = new RegExp(
  String.raw`^\s*(?:(?:please|plz)\s+)?(?:ek\s+)?(?:` +
    String.raw`note\s*[:\-–—]` +
    String.raw`|note\s+(?:kar\s+(?:lo|lena|do|dena|le|lijiye|lijiyega|na)|karlo|karlena|karo|karna|kijiye|kar)\b` +
    String.raw`|(?:yaad|yad)\s+(?:rakh\s+(?:lo|lena|le)|rakhlo|rakhlena|rakhna|rakho|rakhiye|rakhiyega|rakhe|rakh)\b` +
    String.raw`)(?:\s+(?:ki|that)\b)?\s*[:,\-–—]*\s*`,
  'i',
);

/** The words to note, when the message asks for a note; "" when it asks but gives nothing. */
export function noteCommand(message: string): { body: string } | null {
  const found = NOTE.exec(message);
  if (!found) return null;
  const body = message.slice(found[0].length).trim();
  // "note karna kaise band karun?" is a question about notes, not one to keep.
  if (body.endsWith('?')) return null;
  return { body };
}

/** The proposal for a note command; null when there is nothing to note. */
export function noteProposal(body: string, today: string): ProposedAction | null {
  const short = body.length <= SHORT_NOTE && !body.includes('\n');
  const first = body.split('\n').map(usefulLine).find((line) => !isGenericTitle(line)) ?? '';
  const title = cut(first, Math.min(SHORT_NOTE, TITLE_MAX));
  // A short note is all in its title; without a title it must stay in the body.
  return validateAction({ type: 'create_note', title, body: short && title ? '' : body }, today);
}

const NEW_CHAT =
  /^(?:(?:please|plz) )?(?:start )?(?:ek )?(?:new|naya|nayi|nai|nya) ?chat(?: (?:shuru|start|chalu|open))?(?: (?:karo|kar do|kardo|karein|karen|kar|kholo))?(?: (?:please|plz))?$/;

/** True when the whole message asks for a new chat, and nothing else. */
export function newChatCommand(message: string): boolean {
  const words = message.toLowerCase().replace(/[.!,?।]+/g, ' ').replace(/\s+/g, ' ').trim();
  return NEW_CHAT.test(words);
}
