import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildEndpointUrl,
  ConfigError,
  DEFAULT_CONFIG,
  loadConfig,
} from './config.ts';

describe('loadConfig', () => {
  it('trả về giá trị mặc định khi env rỗng', () => {
    const config = loadConfig({});
    assert.deepEqual(config, DEFAULT_CONFIG);
  });

  it('đọc và ghi đè từ env hợp lệ', () => {
    const config = loadConfig({
      OPCUA_HOST: '0.0.0.0',
      OPCUA_PORT: '4841',
      OPCUA_RESOURCE_PATH: '/Custom/Path',
      OPCUA_NAMESPACE_URI: 'urn:test',
      SIMULATION_INTERVAL_MS: '500',
    });
    assert.equal(config.host, '0.0.0.0');
    assert.equal(config.port, 4841);
    assert.equal(config.resourcePath, '/Custom/Path');
    assert.equal(config.namespaceUri, 'urn:test');
    assert.equal(config.simulationIntervalMs, 500);
  });

  it('tự thêm dấu / vào resource path thiếu tiền tố', () => {
    const config = loadConfig({ OPCUA_RESOURCE_PATH: 'FINE/Simulator' });
    assert.equal(config.resourcePath, '/FINE/Simulator');
  });

  it('ném lỗi khi port ngoài khoảng 1..65535', () => {
    assert.throws(() => loadConfig({ OPCUA_PORT: '0' }), ConfigError);
    assert.throws(() => loadConfig({ OPCUA_PORT: '70000' }), ConfigError);
  });

  it('ném lỗi khi port không phải số nguyên', () => {
    assert.throws(() => loadConfig({ OPCUA_PORT: 'abc' }), ConfigError);
    assert.throws(() => loadConfig({ OPCUA_PORT: '12.5' }), ConfigError);
  });

  it('ném lỗi khi interval không dương', () => {
    assert.throws(
      () => loadConfig({ SIMULATION_INTERVAL_MS: '0' }),
      ConfigError,
    );
    assert.throws(
      () => loadConfig({ SIMULATION_INTERVAL_MS: '-100' }),
      ConfigError,
    );
  });

  it('ném lỗi khi interval không phải số', () => {
    assert.throws(
      () => loadConfig({ SIMULATION_INTERVAL_MS: 'fast' }),
      ConfigError,
    );
  });
});

describe('buildEndpointUrl', () => {
  it('dùng localhost cho loopback', () => {
    assert.equal(
      buildEndpointUrl(DEFAULT_CONFIG),
      'opc.tcp://localhost:4840/FINE/Simulator',
    );
  });

  it('dùng localhost cho 0.0.0.0', () => {
    const url = buildEndpointUrl({ ...DEFAULT_CONFIG, host: '0.0.0.0' });
    assert.equal(url, 'opc.tcp://localhost:4840/FINE/Simulator');
  });

  it('giữ nguyên host khác', () => {
    const url = buildEndpointUrl({ ...DEFAULT_CONFIG, host: '192.168.1.5' });
    assert.equal(url, 'opc.tcp://192.168.1.5:4840/FINE/Simulator');
  });
  it('đọc SIMULATOR_TAG_COUNT và kiểm tra giới hạn', () => {
    assert.equal(
      loadConfig({ SIMULATOR_TAG_COUNT: '10000' }).loadTagCount,
      10000,
    );
    assert.throws(() => loadConfig({ SIMULATOR_TAG_COUNT: '-1' }), ConfigError);
    assert.equal(
      loadConfig({ SIMULATOR_TAG_COUNT: '100000' }).loadTagCount,
      100000,
    );
    assert.throws(
      () => loadConfig({ SIMULATOR_TAG_COUNT: '100001' }),
      ConfigError,
    );
  });
  it('đọc SIMULATOR_LOAD_GROUP_SIZE (0 = không chia nhóm)', () => {
    assert.equal(loadConfig({}).loadGroupSize, 500);
    assert.equal(
      loadConfig({ SIMULATOR_LOAD_GROUP_SIZE: '0' }).loadGroupSize,
      0,
    );
    assert.throws(
      () => loadConfig({ SIMULATOR_LOAD_GROUP_SIZE: '-1' }),
      ConfigError,
    );
  });
});
