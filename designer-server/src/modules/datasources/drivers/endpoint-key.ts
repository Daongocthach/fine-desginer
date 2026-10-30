/** Identity of a URL endpoint (`endpoint`, `endpointUrl` or `url`) for duplicate checks. */
export function urlEndpointKey(configValue: unknown): string | null {
  const config =
    configValue &&
    typeof configValue === 'object' &&
    !Array.isArray(configValue)
      ? (configValue as Record<string, unknown>)
      : {};
  const endpointValue = config.endpoint ?? config.endpointUrl ?? config.url;
  if (typeof endpointValue !== 'string' || !endpointValue.trim()) return null;

  const endpoint = endpointValue.trim();
  try {
    const parsed = new URL(endpoint);
    const pathname =
      parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return endpoint.replace(/\/+$/, '').toLowerCase();
  }
}
