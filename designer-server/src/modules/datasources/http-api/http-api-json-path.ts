/**
 * Value at a dotted path of a JSON answer: `access_token`, `data.token`,
 * `items.0.id`; an optional `$.` prefix is accepted. Returns undefined when
 * the path is not there. Own properties only, so `constructor` is not found.
 */
export function readJsonPath(json: unknown, path: string): unknown {
  const trimmed = path.trim();
  const body =
    trimmed === '$'
      ? ''
      : trimmed.startsWith('$.')
        ? trimmed.slice(2)
        : trimmed;
  if (body === '') return json;
  let current: unknown = json;
  for (const segment of body.split('.')) {
    if (current === null || typeof current !== 'object' || segment === '')
      return undefined;
    if (Array.isArray(current)) {
      if (!/^\d+$/.test(segment)) return undefined;
      current = (current as unknown[])[Number(segment)];
    } else {
      if (!Object.prototype.hasOwnProperty.call(current, segment))
        return undefined;
      current = (current as Record<string, unknown>)[segment];
    }
  }
  return current;
}
