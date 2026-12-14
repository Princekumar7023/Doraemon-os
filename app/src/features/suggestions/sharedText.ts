/**
 * What was shared into the app, kept in memory only, so the card can show it while the app is open.
 * The database keeps the card, never the shared text: after a restart the text is gone.
 */
const texts = new Map<string, string>();

export function keepSharedText(ref: string, text: string): void {
  texts.set(ref, text);
}

export function sharedTextOf(ref: string): string | null {
  return texts.get(ref) ?? null;
}
