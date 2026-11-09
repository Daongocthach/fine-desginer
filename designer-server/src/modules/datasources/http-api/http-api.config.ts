import { BadRequestException } from '@nestjs/common';

export function httpApiConfig(config: Record<string, unknown>) {
  try {
    if (
      typeof config.url !== 'string' ||
      !['http:', 'https:'].includes(new URL(config.url).protocol)
    )
      throw new Error();
  } catch {
    throw new BadRequestException('Invalid URL');
  }
  const method = config.method ?? 'GET';
  if (method !== 'GET' && method !== 'POST')
    throw new BadRequestException('Invalid method');
  const headers = config.headers ?? {};
  if (
    typeof headers !== 'object' ||
    Array.isArray(headers) ||
    Object.keys(headers).length > 20
  )
    throw new BadRequestException('Invalid headers');
  for (const [key, value] of Object.entries(headers)) {
    if (
      !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key) ||
      typeof value !== 'string' ||
      /[\r\n\0]/.test(value)
    )
      throw new BadRequestException('Invalid headers');
  }
  if (config.body != null && typeof config.body !== 'string')
    throw new BadRequestException('Invalid body');
  if (config.rowsPath != null && typeof config.rowsPath !== 'string')
    throw new BadRequestException('Invalid rowsPath');
  if (
    config.keyColumn != null &&
    (typeof config.keyColumn !== 'string' || !config.keyColumn.trim())
  )
    throw new BadRequestException('Invalid keyColumn');
  return {
    url: config.url as string,
    method,
    headers: headers as Record<string, string>,
    body:
      method === 'POST'
        ? ((config.body as string | null | undefined) ?? null)
        : null,
    rowsPath: (config.rowsPath as string | undefined) ?? '',
    keyColumn: (config.keyColumn as string | undefined) ?? null,
    pollIntervalMs:
      typeof config.pollIntervalMs === 'number' &&
      Number.isFinite(config.pollIntervalMs)
        ? Math.max(1000, Math.min(60000, config.pollIntervalMs))
        : 5000,
  };
}
