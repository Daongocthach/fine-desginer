const SENSITIVE_CONFIG_KEYS = new Set([
  'password',
  'passphrase',
  'secret',
  'clientsecret',
  'privatekey',
  'accesstoken',
  'refreshtoken',
  'token',
]);

export function redactDatasourceConfig(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactDatasourceConfig(item));
  }
  if (!value || typeof value !== 'object') return value;

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !SENSITIVE_CONFIG_KEYS.has(normalizeKey(key)))
      .map(([key, item]) => [key, redactDatasourceConfig(item)]),
  );
}

function normalizeKey(key: string): string {
  return key.replace(/[_\s-]/g, '').toLowerCase();
}
