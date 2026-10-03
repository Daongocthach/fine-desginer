/**
 * Dựng OPC UA server và address space cho FINE Simulator.
 *
 * CẢNH BÁO BẢO MẬT: server chạy Anonymous + SecurityPolicy.None +
 * MessageSecurityMode.None. Không mã hóa, không xác thực, không bảo vệ write.
 * Chỉ dùng cho local development/test.
 */

import {
  DataType,
  MessageSecurityMode,
  OPCUAServer,
  SecurityPolicy,
  StatusCodes,
  Variant,
  type StatusCode,
  type UAObject,
} from 'node-opcua';

import type { SimulatorConfig } from './config.ts';
import type { Simulation } from './simulation.ts';

/** Tên node hiển thị dưới object FineSimulator. */
export const OBJECT_BROWSE_NAME = 'FineSimulator';

/** Số node tải mỗi nhóm mặc định. */
export const LOAD_GROUP_SIZE = 500;

/**
 * Tên nhóm và tag tải thứ `index` (0-based), ví dụ Group001 / Tag00001.
 * `group` là null khi `groupSize` = 0 (node nằm thẳng dưới Load).
 */
export function loadTagName(
  index: number,
  groupSize = LOAD_GROUP_SIZE,
): { group: string | null; tag: string } {
  return {
    group:
      groupSize > 0
        ? `Group${String(Math.floor(index / groupSize) + 1).padStart(3, '0')}`
        : null,
    tag: `Tag${String(index + 1).padStart(5, '0')}`,
  };
}

function nodeIdString(name: string): string {
  return `s=${OBJECT_BROWSE_NAME}.${name}`;
}

export interface SimulatorServer {
  server: OPCUAServer;
  namespaceIndex: number;
}

/**
 * Tạo OPCUAServer với cấu hình local và Anonymous/None.
 * Chưa khởi tạo — caller phải gọi server.initialize()/start().
 */
export function createServer(config: SimulatorConfig): OPCUAServer {
  return new OPCUAServer({
    port: config.port,
    hostname: config.host,
    resourcePath: config.resourcePath,
    // Chỉ mở endpoint không bảo mật, phục vụ local dev.
    securityPolicies: [SecurityPolicy.None],
    securityModes: [MessageSecurityMode.None],
    allowAnonymous: true,
    buildInfo: {
      productName: 'FINE Designer OPC UA Simulator',
      buildNumber: '0.1.0',
      buildDate: new Date(),
    },
  });
}

/**
 * Xây address space: namespace riêng, object FineSimulator và các variable trực tiếp/lồng nhau.
 * Các variable read-only bind getter; Running và Setpoint có thêm setter validate.
 * Trả về namespace index để tiện tham chiếu/log.
 */
export function buildAddressSpace(
  server: OPCUAServer,
  config: SimulatorConfig,
  simulation: Simulation,
): number {
  const addressSpace = server.engine.addressSpace;
  if (!addressSpace) {
    throw new Error(
      'AddressSpace chưa sẵn sàng; hãy gọi sau server.initialize().',
    );
  }

  const namespace = addressSpace.registerNamespace(config.namespaceUri);
  const rootObject: UAObject = namespace.addObject({
    organizedBy: addressSpace.rootFolder.objects,
    browseName: OBJECT_BROWSE_NAME,
    nodeId: nodeIdString('Root'),
  });

  const addReadOnlyDouble = (
    name: string,
    unit: string,
    read: () => number,
    component: UAObject = rootObject,
    id = name,
  ): void => {
    namespace.addVariable({
      componentOf: component,
      browseName: name,
      nodeId: nodeIdString(id),
      dataType: DataType.Double,
      description: `${name} (${unit})`,
      minimumSamplingInterval: config.simulationIntervalMs,
      accessLevel: 'CurrentRead',
      userAccessLevel: 'CurrentRead',
      value: {
        get: () => new Variant({ dataType: DataType.Double, value: read() }),
      },
    });
  };

  const addReadOnlyBoolean = (
    name: string,
    read: () => boolean,
    component: UAObject = rootObject,
    id = name,
  ): void => {
    namespace.addVariable({
      componentOf: component,
      browseName: name,
      nodeId: nodeIdString(id),
      dataType: DataType.Boolean,
      description: name,
      minimumSamplingInterval: config.simulationIntervalMs,
      accessLevel: 'CurrentRead',
      userAccessLevel: 'CurrentRead',
      value: {
        get: () => new Variant({ dataType: DataType.Boolean, value: read() }),
      },
    });
  };

  // Read-only measurements.
  addReadOnlyDouble(
    'Temperature',
    '°C',
    () => simulation.snapshot().temperature,
  );
  addReadOnlyDouble('Pressure', 'bar', () => simulation.snapshot().pressure);
  addReadOnlyDouble('FlowRate', 'L/min', () => simulation.snapshot().flowRate);
  addReadOnlyDouble('TankLevel', '%', () => simulation.snapshot().tankLevel);
  addReadOnlyBoolean('Alarm', () => simulation.snapshot().alarm);

  // Running: read-write boolean.
  namespace.addVariable({
    componentOf: rootObject,
    browseName: 'Running',
    nodeId: nodeIdString('Running'),
    dataType: DataType.Boolean,
    description: 'Trạng thái chạy; ghi được để start/stop mô phỏng.',
    minimumSamplingInterval: config.simulationIntervalMs,
    accessLevel: 'CurrentRead | CurrentWrite',
    userAccessLevel: 'CurrentRead | CurrentWrite',
    value: {
      get: () =>
        new Variant({
          dataType: DataType.Boolean,
          value: simulation.getRunning(),
        }),
      set: (variant: Variant): StatusCode => {
        const ok = simulation.setRunning(variant.value);
        return ok ? StatusCodes.Good : StatusCodes.BadTypeMismatch;
      },
    },
  });

  // Setpoint: read-write double, giới hạn 0..120.
  namespace.addVariable({
    componentOf: rootObject,
    browseName: 'Setpoint',
    nodeId: nodeIdString('Setpoint'),
    dataType: DataType.Double,
    description: 'Nhiệt độ đặt (°C); ghi được, chỉ nhận số hữu hạn 0..120.',
    minimumSamplingInterval: config.simulationIntervalMs,
    accessLevel: 'CurrentRead | CurrentWrite',
    userAccessLevel: 'CurrentRead | CurrentWrite',
    value: {
      get: () =>
        new Variant({
          dataType: DataType.Double,
          value: simulation.getSetpoint(),
        }),
      set: (variant: Variant): StatusCode => {
        const value = variant.value;
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          return StatusCodes.BadTypeMismatch;
        }
        const ok = simulation.setSetpoint(value);
        return ok ? StatusCodes.Good : StatusCodes.BadOutOfRange;
      },
    },
  });

  // Nested objects exercise recursive browsing/import in FINE Designer.
  const processArea = namespace.addObject({
    componentOf: rootObject,
    browseName: 'ProcessArea',
    nodeId: nodeIdString('ProcessArea'),
  });
  const tank = namespace.addObject({
    componentOf: processArea,
    browseName: 'Tank',
    nodeId: nodeIdString('ProcessArea.Tank'),
  });
  const motor = namespace.addObject({
    componentOf: processArea,
    browseName: 'Motor',
    nodeId: nodeIdString('ProcessArea.Motor'),
  });

  addReadOnlyDouble(
    'Level',
    '%',
    () => simulation.snapshot().tankLevel,
    tank,
    'ProcessArea.Tank.Level',
  );
  addReadOnlyDouble(
    'Temperature',
    '°C',
    () => simulation.snapshot().temperature,
    tank,
    'ProcessArea.Tank.Temperature',
  );
  addReadOnlyDouble(
    'Speed',
    'rpm',
    () => simulation.snapshot().flowRate * 10,
    motor,
    'ProcessArea.Motor.Speed',
  );
  addReadOnlyBoolean(
    'Running',
    () => simulation.getRunning(),
    motor,
    'ProcessArea.Motor.Running',
  );

  // Node tải: FineSimulator.Load[.GroupNNN].TagNNNNN, NodeId s=FineSimulator.Load.TagNNNNN.
  if (config.loadTagCount > 0) {
    const load = namespace.addObject({
      componentOf: rootObject,
      browseName: 'Load',
      nodeId: nodeIdString('Load'),
    });
    const groups = new Map<string, UAObject>();
    for (let index = 0; index < config.loadTagCount; index += 1) {
      const { group, tag } = loadTagName(index, config.loadGroupSize);
      let groupObject: UAObject = load;
      if (group) {
        const existing = groups.get(group);
        if (existing) {
          groupObject = existing;
        } else {
          groupObject = namespace.addObject({
            componentOf: load,
            browseName: group,
            nodeId: nodeIdString(`Load.${group}`),
          });
          groups.set(group, groupObject);
        }
      }
      addReadOnlyDouble(
        tag,
        'unit',
        () => simulation.loadTagValue(index, config.simulationIntervalMs),
        groupObject,
        `Load.${tag}`,
      );
    }
  }

  return namespace.index;
}
