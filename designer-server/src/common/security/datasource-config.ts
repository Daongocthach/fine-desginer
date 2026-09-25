const SENSITIVE_CONFIG_KEYS = new Set([
  'authorization',
  'credential',
  'credentials',
  'password',
  'passwd',
  'passphrase',
  'secret',
  'token',
  'apikey',
  'privatekey',
]);

const SENSITIVE_CONFIG_SUFFIXES = [
  'password',
  'passwd',
  'passphrase',
  'secret',
  'token',
  'apikey',
  'privatekey',
  'credential',
  'credentials',
];

export function redactDatasourceConfig(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactDatasourceConfig(item));
  }
  if (!isObject(value)) return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !isSensitiveConfigKey(key))
      .map(([key, item]) => [key, redactDatasourceConfig(item)]),
  );
}

export function mergeDatasourceConfig(
  current: unknown,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const currentObject = isObject(current) ? current : {};
  const merged = { ...incoming };

  for (const [key, currentValue] of Object.entries(currentObject)) {
    if (isSensitiveConfigKey(key) && !Object.hasOwn(incoming, key)) {
      merged[key] = currentValue;
      continue;
    }
    const incomingValue = incoming[key];
    if (isObject(currentValue) && isObject(incomingValue)) {
      merged[key] = mergeDatasourceConfig(currentValue, incomingValue);
    }
  }

  return merged;
}

function isSensitiveConfigKey(key: string): boolean {
  const normalized = normalizeKey(key);
  return (
    SENSITIVE_CONFIG_KEYS.has(normalized) ||
    SENSITIVE_CONFIG_SUFFIXES.some((suffix) => normalized.endsWith(suffix))
  );
}

function normalizeKey(key: string): string {
  return key.replace(/[_\s-]/g, '').toLowerCase();
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
