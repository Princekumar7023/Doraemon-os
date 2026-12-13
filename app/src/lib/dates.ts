// India has no daylight saving, so a fixed offset is exact and does not depend on device settings.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The calendar date in Asia/Kolkata as YYYY-MM-DD. */
export function todayIST(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The clock time in Asia/Kolkata as HH:mm. */
export function istClock(instant: string): string {
  return new Date(Date.parse(instant) + IST_OFFSET_MS).toISOString().slice(11, 16);
}

/** The UTC instants that bound an IST day: `from` is included, `to` is not. */
export function istDayRange(day: string): { from: string; to: string } {
  const start = Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS;
  return { from: new Date(start).toISOString(), to: new Date(start + DAY_MS).toISOString() };
}

/** Rupees with Indian digit grouping, e.g. ₹1,23,456. Paise are shown only when there are some. */
export function formatINR(n: number): string {
  if (!Number.isFinite(n)) return '₹—';
  const [whole, paise] = Math.abs(n).toFixed(2).split('.');
  const grouped =
    whole.length > 3
      ? `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}`
      : whole;
  const sign = n < 0 && Number(`${whole}.${paise}`) !== 0 ? '-' : '';
  return `${sign}₹${grouped}${paise === '00' ? '' : `.${paise}`}`;
}
