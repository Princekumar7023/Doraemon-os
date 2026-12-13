// "Never repeats": the model is told the last titles, and its title is checked against them here.

const plain = (title: unknown) =>
  typeof title === 'string' ? title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim() : '';

/** True when the card's title is one of `input.recentTitles`, whatever its case or punctuation. */
export function repeatsTitle(card: unknown, input: unknown): boolean {
  const title = plain((card as { title?: unknown } | null)?.title);
  const recent = (input as { recentTitles?: unknown } | null)?.recentTitles;
  return title !== '' && Array.isArray(recent) && recent.some((old) => plain(old) === title);
}
