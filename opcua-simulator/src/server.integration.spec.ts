import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  AttributeIds,
  DataType,
  MessageSecurityMode,
  OPCUAClient,
  SecurityPolicy,
  StatusCodes,
  TimestampsToReturn,
  Variant,
  type ClientSession,
} from 'node-opcua';

import { buildAddressSpace, createServer } from './address-space.ts';
import { DEFAULT_CONFIG, type SimulatorConfig } from './config.ts';
import { Simulation } from './simulation.ts';
import type { OPCUAServer } from 'node-opcua';

const randomPort = 40000 + Math.floor(Math.random() * 10000);
const config: SimulatorConfig = {
  ...DEFAULT_CONFIG,
  host: '127.0.0.1',
  port: randomPort,
  resourcePath: '/FINE/Simulator',
  loadTagCount: 1200,
};
const endpoint = `opc.tcp://localhost:${config.port}${config.resourcePath}`;

let server: OPCUAServer;
let simulation: Simulation;
let nsIndex: number;
let client: OPCUAClient;
let session: ClientSession;

function nodeId(name: string): string {
  return `ns=${nsIndex};s=FineSimulator.${name}`;
}

describe('OPC UA server integration', () => {
  before(async () => {
    simulation = new Simulation();
    server = createServer(config);
    await server.initialize();
    nsIndex = buildAddressSpace(server, config, simulation);
    await server.start();

    client = OPCUAClient.create({
      endpointMustExist: false,
      securityMode: MessageSecurityMode.None,
      securityPolicy: SecurityPolicy.None,
    });
    await client.connect(endpoint);
    session = await client.createSession(); // anonymous
  });

  after(async () => {
    if (session) await session.close();
    if (client) await client.disconnect();
    if (server) await server.shutdown();
  });

  it('kết nối anonymous và browse được FineSimulator', async () => {
    const result = await session.browse(nodeId('Root'));
    assert.ok(result.references && result.references.length >= 7);
    const names = result.references!.map((r) => r.browseName.name);
    for (const expected of [
      'Temperature',
      'Pressure',
      'FlowRate',
      'TankLevel',
      'Running',
      'Alarm',
      'Setpoint',
    ]) {
      assert.ok(names.includes(expected), `thiếu node ${expected}`);
    }
  });

  it('browse được Variable trong các Object lồng nhau', async () => {
    const area = await session.browse(nodeId('ProcessArea'));
    const areaNames =
      area.references?.map((reference) => reference.browseName.name) ?? [];
    assert.ok(areaNames.includes('Tank'));
    assert.ok(areaNames.includes('Motor'));

    const tank = await session.browse(nodeId('ProcessArea.Tank'));
    const tankNames =
      tank.references?.map((reference) => reference.browseName.name) ?? [];
    assert.ok(tankNames.includes('Level'));
    assert.ok(tankNames.includes('Temperature'));
  });

  it('browse nhóm node tải và read được nhiều node trong một request', async () => {
    const load = await session.browse(nodeId('Load'));
    const groups = load.references?.map((r) => r.browseName.name) ?? [];
    assert.deepEqual(groups.sort(), ['Group001', 'Group002', 'Group003']);

    const group = await session.browse(nodeId('Load.Group003'));
    assert.equal(group.references?.length, 200);

    const values = await session.read(
      Array.from({ length: 1200 }, (_, index) => ({
        nodeId: nodeId(`Load.Tag${String(index + 1).padStart(5, '0')}`),
        attributeId: AttributeIds.Value,
      })),
    );
    assert.equal(values.length, 1200);
    assert.ok(
      values.every((dv) => dv.statusCode.value === StatusCodes.Good.value),
    );
  });

  it('SIMULATOR_LOAD_GROUP_SIZE=0 đặt node tải thẳng dưới Load, NodeId không đổi', async () => {
    const flatConfig: SimulatorConfig = {
      ...config,
      port: randomPort + 1,
      loadTagCount: 1200,
      loadGroupSize: 0,
    };
    const flatServer = createServer(flatConfig);
    await flatServer.initialize();
    const flatNs = buildAddressSpace(flatServer, flatConfig, new Simulation());
    await flatServer.start();
    const flatClient = OPCUAClient.create({
      endpointMustExist: false,
      securityMode: MessageSecurityMode.None,
      securityPolicy: SecurityPolicy.None,
    });
    try {
      await flatClient.connect(
        `opc.tcp://localhost:${flatConfig.port}${flatConfig.resourcePath}`,
      );
      const flatSession = await flatClient.createSession();
      const names: string[] = [];
      let page = await flatSession.browse(`ns=${flatNs};s=FineSimulator.Load`);
      names.push(...(page.references ?? []).map((r) => r.browseName.name!));
      while (page.continuationPoint?.length) {
        page = await flatSession.browseNext(page.continuationPoint, false);
        names.push(...(page.references ?? []).map((r) => r.browseName.name!));
      }
      assert.equal(names.length, 1200);
      assert.ok(names.every((name) => name.startsWith('Tag')));
      const [value] = await flatSession.read([
        {
          nodeId: `ns=${flatNs};s=FineSimulator.Load.Tag01200`,
          attributeId: AttributeIds.Value,
        },
      ]);
      assert.equal(value.statusCode.value, StatusCodes.Good.value);
      await flatSession.close();
    } finally {
      await flatClient.disconnect();
      await flatServer.shutdown();
    }
  });

  it('read được đủ bảy node', async () => {
    for (const name of [
      'Temperature',
      'Pressure',
      'FlowRate',
      'TankLevel',
      'Running',
      'Alarm',
      'Setpoint',
    ]) {
      const dv = await session.read({
        nodeId: nodeId(name),
        attributeId: AttributeIds.Value,
      });
      assert.equal(
        dv.statusCode.value,
        StatusCodes.Good.value,
        `read ${name} không Good`,
      );
      assert.notEqual(dv.value.value, undefined, `${name} không có giá trị`);
    }
  });

  it('write thành công vào Setpoint và Running', async () => {
    const setpointStatus = await session.write({
      nodeId: nodeId('Setpoint'),
      attributeId: AttributeIds.Value,
      value: { value: new Variant({ dataType: DataType.Double, value: 85 }) },
    });
    assert.equal(setpointStatus.value, StatusCodes.Good.value);
    assert.equal(simulation.getSetpoint(), 85);

    const runningStatus = await session.write({
      nodeId: nodeId('Running'),
      attributeId: AttributeIds.Value,
      value: {
        value: new Variant({ dataType: DataType.Boolean, value: false }),
      },
    });
    assert.equal(runningStatus.value, StatusCodes.Good.value);
    assert.equal(simulation.getRunning(), false);
  });

  it('từ chối write Setpoint ngoài khoảng', async () => {
    const status = await session.write({
      nodeId: nodeId('Setpoint'),
      attributeId: AttributeIds.Value,
      value: { value: new Variant({ dataType: DataType.Double, value: 999 }) },
    });
    assert.notEqual(status.value, StatusCodes.Good.value);
  });

  it('từ chối write vào node read-only Temperature', async () => {
    const status = await session.write({
      nodeId: nodeId('Temperature'),
      attributeId: AttributeIds.Value,
      value: { value: new Variant({ dataType: DataType.Double, value: 50 }) },
    });
    assert.notEqual(status.value, StatusCodes.Good.value);
  });

  it('giá trị đọc thay đổi sau khi mô phỏng tiến', async () => {
    simulation.setRunning(true);
    simulation.setSetpoint(60);
    // Đưa mô phỏng về trạng thái xác định rồi đọc mốc đầu.
    for (let i = 0; i < 3; i++) simulation.tick(1000);
    const first = await session.read({
      nodeId: nodeId('Pressure'),
      attributeId: AttributeIds.Value,
    });
    for (let i = 0; i < 3; i++) simulation.tick(1000);
    const second = await session.read({
      nodeId: nodeId('Pressure'),
      attributeId: AttributeIds.Value,
    });
    assert.notEqual(first.value.value, second.value.value);
  });

  it('subscription nhận được thông báo giá trị', async () => {
    const subscription = await session.createSubscription2({
      requestedPublishingInterval: 200,
      requestedMaxKeepAliveCount: 10,
      requestedLifetimeCount: 100,
      maxNotificationsPerPublish: 10,
      publishingEnabled: true,
      priority: 1,
    });

    const received = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('không nhận được notification')),
        8000,
      );
      const monitored = subscription.monitor(
        { nodeId: nodeId('Temperature'), attributeId: AttributeIds.Value },
        { samplingInterval: 200, discardOldest: true, queueSize: 10 },
        TimestampsToReturn.Both,
      );
      void monitored.then((item) => {
        item.on('changed', (dataValue) => {
          clearTimeout(timer);
          resolve(dataValue.value.value as number);
        });
      });
      // Tiến mô phỏng để phát sinh thay đổi.
      const advance = setInterval(() => simulation.tick(1000), 150);
      setTimeout(() => clearInterval(advance), 6000);
    });

    assert.equal(typeof received, 'number');
    await subscription.terminate();
  });
});
