export function validateEnvironment(config: Record<string, unknown>) {
  const aiUrl = new URL(
    String(config.AI_BASE_URL ?? 'http://127.0.0.1:20128/v1'),
  );
  if (
    !['http:', 'https:'].includes(aiUrl.protocol) ||
    aiUrl.username ||
    aiUrl.password ||
    aiUrl.search ||
    aiUrl.hash
  )
    throw new Error(
      'AI_BASE_URL must be an HTTP(S) URL without credentials, query or fragment',
    );
  const aiTimeout = Number(config.AI_TIMEOUT_MS ?? 120000);
  if (!Number.isInteger(aiTimeout) || aiTimeout < 1000 || aiTimeout > 300000)
    throw new Error('AI_TIMEOUT_MS must be between 1000 and 300000');
  // Comma-separated model id patterns (`*` wildcard) that accept images; empty keeps the defaults.
  const aiVisionModels =
    config.AI_VISION_MODELS === undefined ||
    String(config.AI_VISION_MODELS).trim() === ''
      ? undefined
      : String(config.AI_VISION_MODELS)
          .split(',')
          .map((pattern) => pattern.trim())
          .filter(Boolean);
  if (
    aiVisionModels &&
    (aiVisionModels.length > 50 ||
      aiVisionModels.some((pattern) => !/^[\w.*/:-]{1,100}$/.test(pattern)))
  )
    throw new Error(
      'AI_VISION_MODELS must be comma-separated model id patterns (letters, digits, . _ - / : and *)',
    );
  const required = ['DATABASE_URL', 'JWT_SECRET'];
  for (const key of required) {
    if (!config[key])
      throw new Error(`Missing required environment variable: ${key}`);
  }
  const jwtSecret = String(config.JWT_SECRET);
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters');
  }
  if (config.NODE_ENV === 'production' && jwtSecret.includes('replace-with')) {
    throw new Error('JWT_SECRET must be replaced before production');
  }
  const port = Number(config.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port');
  }
  const refreshTokenTtlDays = Number(config.REFRESH_TOKEN_TTL_DAYS ?? 7);
  if (!Number.isInteger(refreshTokenTtlDays) || refreshTokenTtlDays < 1) {
    throw new Error('REFRESH_TOKEN_TTL_DAYS must be a positive integer');
  }
  const cookieSameSite = String(config.COOKIE_SAME_SITE ?? 'lax').toLowerCase();
  if (!['strict', 'lax', 'none'].includes(cookieSameSite)) {
    throw new Error('COOKIE_SAME_SITE must be strict, lax, or none');
  }
  const cookieSecure = String(
    config.COOKIE_SECURE ?? config.NODE_ENV === 'production',
  ).toLowerCase();
  if (!['true', 'false'].includes(cookieSecure)) {
    throw new Error('COOKIE_SECURE must be true or false');
  }
  if (
    (config.NODE_ENV === 'production' || cookieSameSite === 'none') &&
    cookieSecure !== 'true'
  ) {
    throw new Error(
      'COOKIE_SECURE must be true in production and with SameSite=None',
    );
  }
  const corsOrigins = String(config.CORS_ORIGINS ?? 'http://localhost:5173');
  const opcUaAllowedHosts = String(
    config.OPC_UA_ALLOWED_HOSTS ??
      (config.NODE_ENV === 'production' ? '' : 'localhost,127.0.0.1,::1'),
  );
  const opcUaSimulatorEnabled = String(
    config.OPC_UA_SIMULATOR_ENABLED ??
      (config.NODE_ENV === 'production' ? 'false' : 'true'),
  ).toLowerCase();
  if (!['true', 'false'].includes(opcUaSimulatorEnabled)) {
    throw new Error('OPC_UA_SIMULATOR_ENABLED must be true or false');
  }
  const opcUaSubscriptionsEnabled = String(
    config.OPC_UA_SUBSCRIPTIONS_ENABLED ?? 'true',
  ).toLowerCase();
  if (!['true', 'false'].includes(opcUaSubscriptionsEnabled)) {
    throw new Error('OPC_UA_SUBSCRIPTIONS_ENABLED must be true or false');
  }
  const opcUaSimulatorPort = Number(config.OPC_UA_SIMULATOR_PORT ?? 4840);
  if (
    !Number.isInteger(opcUaSimulatorPort) ||
    opcUaSimulatorPort < 1 ||
    opcUaSimulatorPort > 65535 ||
    opcUaSimulatorPort === port
  ) {
    throw new Error(
      'OPC_UA_SIMULATOR_PORT must be a valid port different from PORT',
    );
  }
  const opcUaSimulatorResourcePath = String(
    config.OPC_UA_SIMULATOR_RESOURCE_PATH ?? '/UA/FineSimulator',
  );
  if (!/^\/[A-Za-z0-9/_-]+$/.test(opcUaSimulatorResourcePath)) {
    throw new Error(
      'OPC_UA_SIMULATOR_RESOURCE_PATH must be an absolute OPC UA path',
    );
  }
  if (config.NODE_ENV === 'production' && !opcUaAllowedHosts.trim()) {
    throw new Error('OPC_UA_ALLOWED_HOSTS is required in production');
  }
  // Local Redis (docker compose up -d redis) is used by default outside
  // production; set REDIS_URL="" to run with in-process caching only.
  const redisUrl = String(
    config.REDIS_URL ??
      (config.NODE_ENV === 'production' ? '' : 'redis://127.0.0.1:6379'),
  ).trim();
  if (redisUrl) {
    let parsed: URL;
    try {
      parsed = new URL(redisUrl);
    } catch {
      throw new Error('REDIS_URL must be a valid redis:// or rediss:// URL');
    }
    if (!['redis:', 'rediss:'].includes(parsed.protocol)) {
      throw new Error('REDIS_URL must use redis:// or rediss://');
    }
  }
  const redisKeyPrefix = String(config.REDIS_KEY_PREFIX ?? 'fine:');
  if (!/^[A-Za-z0-9:_-]{1,32}$/.test(redisKeyPrefix)) {
    throw new Error(
      'REDIS_KEY_PREFIX must be 1-32 characters of letters, digits, : _ -',
    );
  }
  const trustProxy = Number(config.TRUST_PROXY ?? 0);
  if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 10) {
    throw new Error('TRUST_PROXY must be the number of proxy hops (0-10)');
  }
  if (
    config.NODE_ENV === 'production' &&
    corsOrigins.split(',').some((origin) => origin.trim() === '*')
  ) {
    throw new Error('CORS_ORIGINS cannot contain a wildcard in production');
  }
  return {
    ...config,
    AI_BASE_URL: aiUrl.toString().replace(/\/$/, ''),
    AI_TIMEOUT_MS: aiTimeout,
    AI_VISION_MODELS: aiVisionModels,
    PORT: port,
    JWT_EXPIRES_IN: config.JWT_EXPIRES_IN ?? '15m',
    REFRESH_TOKEN_TTL_DAYS: refreshTokenTtlDays,
    REFRESH_COOKIE_NAME: config.REFRESH_COOKIE_NAME ?? 'fine_refresh_token',
    COOKIE_SAME_SITE: cookieSameSite,
    COOKIE_SECURE: cookieSecure,
    CORS_ORIGINS: corsOrigins,
    OPC_UA_ALLOWED_HOSTS: opcUaAllowedHosts,
    TRUST_PROXY: trustProxy,
    REDIS_URL: redisUrl || undefined,
    REDIS_KEY_PREFIX: redisKeyPrefix,
    OPC_UA_SIMULATOR_ENABLED: opcUaSimulatorEnabled === 'true',
    OPC_UA_SUBSCRIPTIONS_ENABLED: opcUaSubscriptionsEnabled === 'true',
    OPC_UA_SIMULATOR_HOST: config.OPC_UA_SIMULATOR_HOST ?? '127.0.0.1',
    OPC_UA_SIMULATOR_PORT: opcUaSimulatorPort,
    OPC_UA_SIMULATOR_RESOURCE_PATH: opcUaSimulatorResourcePath,
  };
}
