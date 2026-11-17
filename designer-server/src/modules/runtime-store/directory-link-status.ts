/** Reachability of the runtime links saved in a project directory. */
export type LinkStatus = 'up' | 'down';

const CHECK_TIMEOUT_MS = 3000;
const MAX_LINKS = 200;

/**
 * Asks each link once (GET, no redirects followed, body discarded). Any HTTP
 * answer below 500 counts as reachable; errors, timeouts and 5xx are down.
 * Only links already saved in the directory are checked, never caller input.
 */
export async function checkLinks(
  urls: readonly string[],
  fetcher: typeof fetch = fetch,
): Promise<Record<string, LinkStatus>> {
  const unique = [...new Set(urls.filter(Boolean))].slice(0, MAX_LINKS);
  const entries = await Promise.all(
    unique.map(async (url): Promise<[string, LinkStatus]> => {
      try {
        const response = await fetcher(url, {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        });
        await response.body?.cancel().catch(() => undefined);
        return [url, response.status < 500 ? 'up' : 'down'];
      } catch {
        return [url, 'down'];
      }
    }),
  );
  return Object.fromEntries(entries);
}
