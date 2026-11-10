import type { HttpApiConfig, HttpApiFormField } from './http-api.config';

export type HttpApiRequestParts = {
  headers: Record<string, string>;
  body: string | FormData | null;
};

function hasHeader(headers: Record<string, string>, name: string): boolean {
  return Object.keys(headers).some((k) => k.toLowerCase() === name);
}

/** Like Postman: a JSON body without a Content-Type header is sent as JSON. */
export function withJsonContentType<
  T extends { headers: Record<string, string>; body: string | null },
>(config: T): T {
  if (!config.body?.trim()) return config;
  if (hasHeader(config.headers, 'content-type')) return config;
  try {
    JSON.parse(config.body);
  } catch {
    return config;
  }
  return {
    ...config,
    headers: { ...config.headers, 'Content-Type': 'application/json' },
  };
}

/** Enabled rows with a non-empty key; values are kept as typed. */
function activeRows(fields: HttpApiFormField[]) {
  return fields
    .filter((field) => field.enabled)
    .map((field) => ({ key: field.key.trim(), value: field.value }))
    .filter((field) => field.key !== '');
}

/**
 * Headers and body to send for a config, by bodyType. GET never has a body;
 * form-data drops a user Content-Type so fetch can set the multipart boundary.
 */
export function httpApiRequestParts(
  config: HttpApiConfig,
): HttpApiRequestParts {
  if (config.method === 'GET') return { headers: config.headers, body: null };
  if (config.bodyType === 'form-data') {
    const form = new FormData();
    for (const { key, value } of activeRows(config.formFields))
      form.append(key, value);
    return {
      headers: Object.fromEntries(
        Object.entries(config.headers).filter(
          ([k]) => k.toLowerCase() !== 'content-type',
        ),
      ),
      body: form,
    };
  }
  if (config.bodyType === 'urlencoded') {
    const params = new URLSearchParams();
    for (const { key, value } of activeRows(config.formFields))
      params.append(key, value);
    return {
      headers: hasHeader(config.headers, 'content-type')
        ? config.headers
        : {
            ...config.headers,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
      body: params.toString(),
    };
  }
  const raw = withJsonContentType({
    headers: config.headers,
    body: config.body,
  });
  return { headers: raw.headers, body: raw.body };
}
