/**
 * Cấu hình runtime cho OPC UA simulator.
 *
 * Đọc từ process.env với giá trị mặc định an toàn cho local dev.
 * KHÔNG dùng cho Internet/production: server chạy Anonymous + Security None.
 */

export interface SimulatorConfig {
  /** Địa chỉ bind. Mặc định 127.0.0.1 để chỉ phục vụ local. */
  host: string;
  /** Cổng TCP OPC UA (1..65535). */
  port: number;
  /** Resource path của endpoint, ví dụ /FINE/Simulator. */
  resourcePath: string;
  /** Namespace URI của address space. */
  namespaceUri: string;
  /** Chu kỳ cập nhật mô phỏng, tính bằng mili giây (> 0). */
  simulationIntervalMs: number;
  /**
   * Số node tải bổ sung dưới FineSimulator.Load (0..100000), dùng để thử
   * hiệu năng với hàng nghìn tag. Mặc định 0 (không tạo).
   */
  loadTagCount: number;
  /**
   * Số node tải mỗi nhóm GroupNNN dưới Load. 0 = không chia nhóm, mọi node
   * nằm thẳng dưới Load (để thử browse phân trang). Mặc định 500.
   */
  loadGroupSize: number;
}

/** Giới hạn trên của SIMULATOR_TAG_COUNT. */
export const MAX_LOAD_TAG_COUNT = 100_000;

export const DEFAULT_CONFIG: SimulatorConfig = {
  host: '127.0.0.1',
  port: 4840,
  resourcePath: '/FINE/Simulator',
  namespaceUri: 'urn:fine-designer:opcua-simulator',
  simulationIntervalMs: 1000,
  loadTagCount: 0,
  loadGroupSize: 500,
};

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

type EnvSource = Record<string, string | undefined>;

function parseInteger(
  raw: string | undefined,
  fallback: number,
  fieldName: string,
): number {
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new ConfigError(
      `${fieldName} phải là số nguyên, nhận được "${raw}".`,
    );
  }
  return Number.parseInt(trimmed, 10);
}

function normalizeResourcePath(
  raw: string | undefined,
  fallback: string,
): string {
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const trimmed = raw.trim();
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

/**
 * Đọc và kiểm tra cấu hình từ biến môi trường.
 * Ném ConfigError nếu giá trị không hợp lệ.
 */
export function loadConfig(env: EnvSource = process.env): SimulatorConfig {
  const host =
    env.OPCUA_HOST && env.OPCUA_HOST.trim() !== ''
      ? env.OPCUA_HOST.trim()
      : DEFAULT_CONFIG.host;

  const port = parseInteger(env.OPCUA_PORT, DEFAULT_CONFIG.port, 'OPCUA_PORT');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigError(
      `OPCUA_PORT phải nằm trong khoảng 1..65535, nhận được ${port}.`,
    );
  }

  const resourcePath = normalizeResourcePath(
    env.OPCUA_RESOURCE_PATH,
    DEFAULT_CONFIG.resourcePath,
  );

  const namespaceUri =
    env.OPCUA_NAMESPACE_URI && env.OPCUA_NAMESPACE_URI.trim() !== ''
      ? env.OPCUA_NAMESPACE_URI.trim()
      : DEFAULT_CONFIG.namespaceUri;

  const simulationIntervalMs = parseInteger(
    env.SIMULATION_INTERVAL_MS,
    DEFAULT_CONFIG.simulationIntervalMs,
    'SIMULATION_INTERVAL_MS',
  );
  if (simulationIntervalMs <= 0) {
    throw new ConfigError(
      `SIMULATION_INTERVAL_MS phải là số dương, nhận được ${simulationIntervalMs}.`,
    );
  }

  const loadTagCount = parseInteger(
    env.SIMULATOR_TAG_COUNT,
    DEFAULT_CONFIG.loadTagCount,
    'SIMULATOR_TAG_COUNT',
  );
  if (loadTagCount < 0 || loadTagCount > MAX_LOAD_TAG_COUNT) {
    throw new ConfigError(
      `SIMULATOR_TAG_COUNT phải nằm trong khoảng 0..${MAX_LOAD_TAG_COUNT}, nhận được ${loadTagCount}.`,
    );
  }

  const loadGroupSize = parseInteger(
    env.SIMULATOR_LOAD_GROUP_SIZE,
    DEFAULT_CONFIG.loadGroupSize,
    'SIMULATOR_LOAD_GROUP_SIZE',
  );
  if (loadGroupSize < 0 || loadGroupSize > MAX_LOAD_TAG_COUNT) {
    throw new ConfigError(
      `SIMULATOR_LOAD_GROUP_SIZE phải nằm trong khoảng 0..${MAX_LOAD_TAG_COUNT}, nhận được ${loadGroupSize}.`,
    );
  }

  return {
    host,
    port,
    resourcePath,
    namespaceUri,
    simulationIntervalMs,
    loadTagCount,
    loadGroupSize,
  };
}

/** Endpoint hiển thị cho client, dùng localhost khi bind loopback. */
export function buildEndpointUrl(config: SimulatorConfig): string {
  const displayHost =
    config.host === '127.0.0.1' || config.host === '0.0.0.0'
      ? 'localhost'
      : config.host;
  return `opc.tcp://${displayHost}:${config.port}${config.resourcePath}`;
}
