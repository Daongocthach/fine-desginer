import { OPTIONAL_DRIVER_IDS } from '../modules/datasources/drivers/driver-ids';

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
  // Thinking depth sent as `reasoning_effort`; empty leaves the model default.
  const aiReasoningEffort =
    String(config.AI_REASONING_EFFORT ?? '')
      .trim()
      .toLowerCase() || undefined;
  if (
    aiReasoningEffort &&
    !['none', 'minimal', 'low', 'medium', 'high'].includes(aiReasoningEffort)
  )
    throw new Error(
      'AI_REASONING_EFFORT must be none, minimal, low, medium or high',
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
  // Modbus TCP PLCs the backend may connect to: exact IPv4 hosts, CIDR ranges
  // (192.168.1.0/24) or "*". Loopback only by default outside production.
  const modbusAllowedHosts = String(
    config.MODBUS_ALLOWED_HOSTS ??
      (config.NODE_ENV === 'production' ? '' : '127.0.0.1'),
  );
  if (config.NODE_ENV === 'production' && !modbusAllowedHosts.trim()) {
    throw new Error('MODBUS_ALLOWED_HOSTS is required in production');
  }
  for (const entry of modbusAllowedHosts.split(',').map((e) => e.trim())) {
    if (
      entry &&
      entry !== '*' &&
      entry.toLowerCase() !== 'localhost' &&
      !/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(entry)
    )
      throw new Error(
        `MODBUS_ALLOWED_HOSTS entry "${entry}" must be an IPv4 address, an IPv4 CIDR range or *`,
      );
  }
  // Serial ports Modbus RTU connections may open: exact paths, prefixes
  // ending in "*" (/dev/ttyUSB*) or "*". None by default.
  const modbusAllowedSerialPorts = String(
    config.MODBUS_ALLOWED_SERIAL_PORTS ?? '',
  );
  for (const entry of modbusAllowedSerialPorts
    .split(',')
    .map((e) => e.trim())) {
    if (entry && entry !== '*' && !/^(\/dev\/\S+|COM\d*\*?)$/.test(entry))
      throw new Error(
        `MODBUS_ALLOWED_SERIAL_PORTS entry "${entry}" must be a serial port path such as /dev/ttyUSB0, a prefix such as /dev/ttyUSB*, or *`,
      );
  }
  // Protocol drivers this site runs (comma-separated ids); all when unset.
  // Internal variables and the simulator always run.
  const enabledDrivers =
    config.ENABLED_DRIVERS === undefined ||
    String(config.ENABLED_DRIVERS).trim() === ''
      ? undefined
      : String(config.ENABLED_DRIVERS)
          .split(',')
          .map((entry) => entry.trim().toLowerCase())
          .filter(Boolean);
  for (const id of enabledDrivers ?? [])
    if (!(OPTIONAL_DRIVER_IDS as readonly string[]).includes(id))
      throw new Error(
        `ENABLED_DRIVERS entry "${id}" must be one of ${OPTIONAL_DRIVER_IDS.join(', ')}`,
      );
  // MQTT brokers the backend may connect to: hostnames or IPs, or "*". Outside
  // production loopback is allowed; in production none until it is set.
  const mqttAllowedHosts = String(
    config.MQTT_ALLOWED_HOSTS ??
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
  const integer = (key: string, fallback: number, min: number, max: number) => {
    const value = Number(config[key] ?? fallback);
    if (!Number.isInteger(value) || value < min || value > max)
      throw new Error(`${key} must be an integer between ${min} and ${max}`);
    return value;
  };
  const directory = (key: string, fallback: string) => {
    const value = String(config[key] ?? fallback).trim();
    if (!value || value.includes('\0'))
      throw new Error(`${key} must be a directory path`);
    return value;
  };
  const releaseWorkerEnabled = String(
    config.RELEASE_WORKER_ENABLED ?? 'true',
  ).toLowerCase();
  if (!['true', 'false'].includes(releaseWorkerEnabled))
    throw new Error('RELEASE_WORKER_ENABLED must be true or false');

  const allowRegistration = String(
    config.ALLOW_REGISTRATION ??
      (config.NODE_ENV === 'production' ? 'false' : 'true'),
  ).toLowerCase();
  if (!['true', 'false'].includes(allowRegistration))
    throw new Error('ALLOW_REGISTRATION must be true or false');
  const monitoringEnabled = String(
    config.MONITORING_ENABLED ?? 'true',
  ).toLowerCase();
  if (!['true', 'false'].includes(monitoringEnabled))
    throw new Error('MONITORING_ENABLED must be true or false');

  const dbCredentialsKey = String(
    config.DATABASE_CONNECTIONS_ENCRYPTION_KEY ?? '',
  ).trim();
  if (
    dbCredentialsKey &&
    (!/^[A-Za-z0-9+/]{43}=$/.test(dbCredentialsKey) ||
      Buffer.from(dbCredentialsKey, 'base64').length !== 32)
  ) {
    throw new Error(
      'DATABASE_CONNECTIONS_ENCRYPTION_KEY must be the base64 encoding of exactly 32 bytes (openssl rand -base64 32)',
    );
  }

  const rawFirst = config.RUNTIME_PORT_FIRST;
  const rawLast = config.RUNTIME_PORT_LAST;
  const hasFirst =
    rawFirst !== undefined && rawFirst !== null && String(rawFirst).trim() !== '';
  const hasLast =
    rawLast !== undefined && rawLast !== null && String(rawLast).trim() !== '';

  let runtimePortFirst: number | undefined;
  let runtimePortLast: number | undefined;

  if (hasFirst !== hasLast) {
    throw new Error(
      'Both RUNTIME_PORT_FIRST and RUNTIME_PORT_LAST must be configured together',
    );
  }

  if (hasFirst && hasLast) {
    const first = Number(rawFirst);
    const last = Number(rawLast);
    if (
      !Number.isInteger(first) ||
      !Number.isInteger(last) ||
      first < 1024 ||
      first > 65535 ||
      last < 1024 ||
      last > 65535
    ) {
      throw new Error(
        'RUNTIME_PORT_FIRST and RUNTIME_PORT_LAST must be integers between 1024 and 65535',
      );
    }
    if (first > last) {
      throw new Error(
        'RUNTIME_PORT_FIRST must be less than or equal to RUNTIME_PORT_LAST',
      );
    }
    if (last - first + 1 > 200) {
      throw new Error('The runtime port range cannot exceed 200 ports');
    }
    runtimePortFirst = first;
    runtimePortLast = last;
  }

  const runtimePortListen = String(
    config.RUNTIME_PORT_LISTEN ?? 'false',
  ).trim().toLowerCase();
  if (!['true', 'false'].includes(runtimePortListen)) {
    throw new Error('RUNTIME_PORT_LISTEN must be true or false');
  }

  return {
    ...config,
    RUNTIME_PORT_FIRST: runtimePortFirst,
    RUNTIME_PORT_LAST: runtimePortLast,
    RUNTIME_PORT_LISTEN: runtimePortListen === 'true',
    DATABASE_CONNECTIONS_ENCRYPTION_KEY: dbCredentialsKey || undefined,
    // Release builds and project packages (see README "Publish, export, import").
    RELEASE_STORAGE_DIR: directory('RELEASE_STORAGE_DIR', 'storage/releases'),
    RUNTIME_DATA_DIR: directory('RUNTIME_DATA_DIR', 'storage/runtime'),
    RELEASE_WORK_DIR: directory('RELEASE_WORK_DIR', 'storage/work'),
    RUNTIME_TEMPLATE_DIR: directory(
      'RUNTIME_TEMPLATE_DIR',
      '../designer-web/dist-runtime',
    ),
    RELEASE_WORKER_ENABLED: releaseWorkerEnabled === 'true',
    // Self-registration of designer accounts (off by default in production).
    ALLOW_REGISTRATION: allowRegistration === 'true',
    // Alarm evaluation and historian of running projects.
    MONITORING_ENABLED: monitoringEnabled === 'true',
    HISTORY_RETENTION_DAYS: integer('HISTORY_RETENTION_DAYS', 90, 1, 3650),
    ALARM_RETENTION_DAYS: integer('ALARM_RETENTION_DAYS', 365, 1, 3650),
    AUDIT_RETENTION_DAYS: integer('AUDIT_RETENTION_DAYS', 365, 1, 3650),
    LOGIN_MAX_FAILURES: integer('LOGIN_MAX_FAILURES', 5, 1, 100),
    RELEASE_BUILD_CONCURRENCY: integer('RELEASE_BUILD_CONCURRENCY', 1, 1, 4),
    RELEASE_BUILD_TIMEOUT_MS: integer(
      'RELEASE_BUILD_TIMEOUT_MS',
      120_000,
      5_000,
      1_800_000,
    ),
    RELEASE_BUILD_MAX_ATTEMPTS: integer('RELEASE_BUILD_MAX_ATTEMPTS', 2, 1, 5),
    PROJECT_IMPORT_MAX_FILES: integer(
      'PROJECT_IMPORT_MAX_FILES',
      5000,
      10,
      100_000,
    ),
    // Python interpreter with cascadio: native CAD conversion of models too large
    // for the WebAssembly converter. Empty disables the fallback.
    CAD_CONVERTER_PYTHON: String(
      config.CAD_CONVERTER_PYTHON ?? 'python3',
    ).trim(),
    AI_BASE_URL: aiUrl.toString().replace(/\/$/, ''),
    AI_TIMEOUT_MS: aiTimeout,
    AI_VISION_MODELS: aiVisionModels,
    AI_REASONING_EFFORT: aiReasoningEffort,
    // Tool-using agent loop; "false" keeps the single-call design agent.
    AI_AGENT_LOOP: !['false', '0', 'off', 'no'].includes(
      String(config.AI_AGENT_LOOP ?? 'true')
        .trim()
        .toLowerCase(),
    ),
    // MCP endpoint (/api/mcp) for Claude Code, VSCode...; "false" turns it off.
    MCP_ENABLED: !['false', '0', 'off', 'no'].includes(
      String(config.MCP_ENABLED ?? 'true')
        .trim()
        .toLowerCase(),
    ),
    PORT: port,
    JWT_EXPIRES_IN: config.JWT_EXPIRES_IN ?? '15m',
    REFRESH_TOKEN_TTL_DAYS: refreshTokenTtlDays,
    REFRESH_COOKIE_NAME: config.REFRESH_COOKIE_NAME ?? 'fine_refresh_token',
    COOKIE_SAME_SITE: cookieSameSite,
    COOKIE_SECURE: cookieSecure,
    CORS_ORIGINS: corsOrigins,
    OPC_UA_ALLOWED_HOSTS: opcUaAllowedHosts,
    MODBUS_ALLOWED_HOSTS: modbusAllowedHosts,
    MODBUS_ALLOWED_SERIAL_PORTS: modbusAllowedSerialPorts,
    ENABLED_DRIVERS: enabledDrivers,
    MQTT_ALLOWED_HOSTS: mqttAllowedHosts,
    TRUST_PROXY: trustProxy,
    OPC_UA_SIMULATOR_ENABLED: opcUaSimulatorEnabled === 'true',
    OPC_UA_SUBSCRIPTIONS_ENABLED: opcUaSubscriptionsEnabled === 'true',
    OPC_UA_SIMULATOR_HOST: config.OPC_UA_SIMULATOR_HOST ?? '127.0.0.1',
    OPC_UA_SIMULATOR_PORT: opcUaSimulatorPort,
    OPC_UA_SIMULATOR_RESOURCE_PATH: opcUaSimulatorResourcePath,
  };
}
