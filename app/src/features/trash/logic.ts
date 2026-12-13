/** How long something stays in Recently Deleted (the database's purge_deleted uses the same). */
export const KEEP_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days until it is removed for good; at least 0. */
export function daysLeft(deletedAt: string, now: number): number {
  // The server sends microseconds; only milliseconds are safe to parse on every engine.
  const at = Date.parse(deletedAt.replace(/(\.\d{3})\d+/, '$1'));
  if (Number.isNaN(at)) return KEEP_DAYS;
  return Math.max(0, Math.ceil((at + KEEP_DAYS * DAY_MS - now) / DAY_MS));
}
