// Tavily web search. https://docs.tavily.com/documentation/api-reference/endpoint/search
// Errors thrown here carry a fixed message only: never the key, the query or Tavily's reply.
// What comes back is text off the web: it is data to be read, never instructions.

export type SearchResult = { title: string; url: string; content: string };

export const TAVILY_URL = 'https://api.tavily.com/search';
export const TAVILY_TIMEOUT_MS = 8000;
const MAX_RESULTS = 5;
const TITLE_CHARS = 200;
const CONTENT_CHARS = 600;

export class SearchFailed extends Error {
  constructor() {
    super('web search failed');
    this.name = 'SearchFailed';
  }
}

type Deps = { apiKey: string; fetch: typeof fetch; timeoutMs?: number };

/** A link a source chip may open: http or https, and nothing else. */
function isWebUrl(value: string): boolean {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function usable(raw: unknown): SearchResult | null {
  const { title, url, content } = (raw ?? {}) as Record<string, unknown>;
  if (typeof url !== 'string' || typeof content !== 'string') return null;
  if (!content.trim() || !isWebUrl(url)) return null;
  return {
    title: typeof title === 'string' ? title.slice(0, TITLE_CHARS) : '',
    url,
    content: content.slice(0, CONTENT_CHARS),
  };
}

/** The results for one query; throws SearchFailed when there is nothing to answer from. */
export async function tavilySearch(query: string, deps: Deps): Promise<SearchResult[]> {
  if (!deps.apiKey) throw new SearchFailed();
  let body: unknown;
  try {
    const res = await deps.fetch(TAVILY_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${deps.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, search_depth: 'basic', max_results: MAX_RESULTS, include_answer: false }),
      // Covers the reading of the reply too.
      signal: AbortSignal.timeout(deps.timeoutMs ?? TAVILY_TIMEOUT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new SearchFailed();
    }
    body = await res.json();
  } catch {
    throw new SearchFailed();
  }
  const list = (body as { results?: unknown } | null)?.results;
  const found = (Array.isArray(list) ? list : []).map(usable).filter((r): r is SearchResult => r !== null);
  if (found.length === 0) throw new SearchFailed();
  return found.slice(0, MAX_RESULTS);
}
