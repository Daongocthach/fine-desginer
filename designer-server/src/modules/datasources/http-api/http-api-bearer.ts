/** Whether the headers already carry an Authorization header (any case). */
export function hasAuthorization(headers: Record<string, string>): boolean {
  return Object.keys(headers).some(
    (key) => key.toLowerCase() === 'authorization',
  );
}

/**
 * Authorization header for a token; none without a token, and never over an
 * Authorization header the request already sets.
 */
export function bearerHeaders(
  headers: Record<string, string>,
  token: string | null,
): Record<string, string> {
  return token && !hasAuthorization(headers)
    ? { Authorization: `Bearer ${token}` }
    : {};
}

/** Adds headers to a parsed config (after {{vars}} were applied). */
export function withExtraHeaders<T extends { headers: Record<string, string> }>(
  config: T,
  extra: Record<string, string>,
): T {
  if (!Object.keys(extra).length) return config;
  return { ...config, headers: { ...config.headers, ...extra } };
}
