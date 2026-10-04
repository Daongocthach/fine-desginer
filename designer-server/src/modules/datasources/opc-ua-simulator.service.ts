import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DataType,
  MessageSecurityMode,
  OPCUAServer,
  SecurityPolicy,
  StatusCodes,
  Variant,
} from 'node-opcua';

@Injectable()
export class OpcUaSimulatorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OpcUaSimulatorService.name);
  private server?: OPCUAServer;
  private startedAt = Date.now();
  private setpoint = 65;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    if (!this.config.get<boolean>('OPC_UA_SIMULATOR_ENABLED', false)) return;

    const port = this.config.get<number>('OPC_UA_SIMULATOR_PORT', 4840);
    const resourcePath = this.config.get<string>(
      'OPC_UA_SIMULATOR_RESOURCE_PATH',
      '/UA/FineSimulator',
    );
    const host = this.config.get<string>('OPC_UA_SIMULATOR_HOST', '127.0.0.1');

    const server = new OPCUAServer({
      port,
      host,
      hostname: host,
      resourcePath,
      allowAnonymous: true,
      securityModes: [MessageSecurityMode.None],
      securityPolicies: [SecurityPolicy.None],
      buildInfo: {
        productName: 'FINE OPC UA Simulator',
        productUri: 'urn:fine-designer:opcua-simulator',
        manufacturerName: 'FINE Designer',
        softwareVersion: '0.1.0',
        buildNumber: '1',
        buildDate: new Date(),
      },
    });

    await server.initialize();
    this.installAddressSpace(server);
    await server.start();
    this.server = server;
    this.startedAt = Date.now();
    this.logger.log(
      `OPC UA simulator listening at opc.tcp://${host}:${port}${resourcePath}`,
    );
  }

  async onModuleDestroy() {
    const server = this.server;
    this.server = undefined;
    if (server) await server.shutdown(500);
  }

  private installAddressSpace(server: OPCUAServer) {
    const addressSpace = server.engine.addressSpace;
    if (!addressSpace)
      throw new Error('OPC UA simulator address space is unavailable');

    const namespace = addressSpace.getOwnNamespace();
    const device = namespace.addObject({
      organizedBy: addressSpace.rootFolder.objects,
      browseName: 'FineSimulator',
      nodeId: 'ns=1;s=FineSimulator',
    });

    this.addNumber(namespace, device, 'Temperature', '°C', () =>
      this.sine(20, 95, 12_000),
    );
    this.addNumber(namespace, device, 'Pressure', 'bar', () =>
      this.sawtooth(1, 10, 15_000),
    );
    this.addNumber(namespace, device, 'Speed', 'rpm', () =>
      this.sine(600, 1_800, 8_000),
    );
    this.addNumber(namespace, device, 'Flow', 'm³/h', () =>
      this.sine(15, 80, 10_000),
    );

    namespace.addVariable({
      componentOf: device,
      browseName: 'Running',
      nodeId: 'ns=1;s=Running',
      dataType: 'Boolean',
      minimumSamplingInterval: 100,
      value: {
        get: () =>
          new Variant({
            dataType: DataType.Boolean,
            value: this.toggle(10_000),
          }),
      },
    });
    namespace.addVariable({
      componentOf: device,
      browseName: 'Alarm',
      nodeId: 'ns=1;s=Alarm',
      dataType: 'Boolean',
      minimumSamplingInterval: 100,
      value: {
        get: () =>
          new Variant({
            dataType: DataType.Boolean,
            value: this.sine(0, 100, 12_000) > 90,
          }),
      },
    });
    namespace.addVariable({
      componentOf: device,
      browseName: 'Counter',
      nodeId: 'ns=1;s=Counter',
      dataType: 'UInt32',
      minimumSamplingInterval: 100,
      value: {
        get: () =>
          new Variant({
            dataType: DataType.UInt32,
            value: Math.floor((Date.now() - this.startedAt) / 1_000),
          }),
      },
    });
    namespace.addVariable({
      componentOf: device,
      browseName: 'Setpoint',
      nodeId: 'ns=1;s=Setpoint',
      dataType: 'Double',
      minimumSamplingInterval: 100,
      value: {
        get: () =>
          new Variant({ dataType: DataType.Double, value: this.setpoint }),
        set: (variant: Variant) => {
          const value = Number(variant.value);
          if (!Number.isFinite(value)) return StatusCodes.BadTypeMismatch;
          this.setpoint = Math.min(100, Math.max(0, value));
          return StatusCodes.Good;
        },
      },
    });

    const liveFolder = namespace.addObject({
      organizedBy: device,
      browseName: 'Live',
      nodeId: 'ns=1;s=Live',
    });
    this.installLiveTags(namespace, liveFolder);

    const loadFolder = namespace.addObject({
      organizedBy: device,
      browseName: 'Load',
      nodeId: 'ns=1;s=FineSimulator.Load',
    });
    this.installLoadTags(namespace, loadFolder);
  }

  private installLiveTags(
    namespace: ReturnType<
      NonNullable<OPCUAServer['engine']['addressSpace']>['getOwnNamespace']
    >,
    parent: Parameters<typeof namespace.addVariable>[0]['componentOf'],
  ) {
    for (let i = 1; i <= 1000; i++) {
      const tagSuffix = String(i).padStart(4, '0');
      const browseName = `Tag${tagSuffix}`;
      const nodeId = `ns=1;s=Live.Tag${tagSuffix}`;

      const kind =
        i <= 334
          ? i <= 234
            ? 'FLOAT'
            : i <= 301
              ? 'BOOLEAN'
              : 'INTEGER'
          : i <= 667
            ? i <= 567
              ? 'FLOAT'
              : i <= 634
                ? 'BOOLEAN'
                : 'INTEGER'
            : i <= 900
              ? 'FLOAT'
              : i <= 966
                ? 'BOOLEAN'
                : 'INTEGER';

      if (kind === 'FLOAT') {
        // 700 Float (Double) variables across 3 areas
        let unit = '°C';
        let description = `Temperature ${browseName} (${unit})`;
        let getValue: () => number;

        const sub = i % 7;
        if (sub === 0) {
          unit = '°C';
          description = `Temperature ${browseName} (${unit})`;
          const min = 20 + (i % 20);
          const max = 80 + (i % 40);
          const period = 8000 + (i % 15) * 1000;
          const phase = (i * 37) % 360;
          getValue = () => this.sine(min, max, period, phase);
        } else if (sub === 1) {
          unit = 'bar';
          description = `Pressure ${browseName} (${unit})`;
          const min = 1.0 + (i % 5) * 0.5;
          const max = 8.0 + (i % 8);
          const period = 6000 + (i % 12) * 1000;
          getValue = () => this.sawtooth(min, max, period);
        } else if (sub === 2) {
          unit = 'm³/h';
          description = `Flow ${browseName} (${unit})`;
          const min = 10.0 + (i % 10);
          const max = 100.0 + (i % 50);
          const period = 5000 + (i % 10) * 1200;
          const phase = (i * 53) % 360;
          getValue = () => this.sine(min, max, period, phase);
        } else if (sub === 3) {
          unit = 'rpm';
          description = `Speed ${browseName} (${unit})`;
          const min = 500 + (i % 200);
          const max = 2200 + (i % 600);
          const period = 7000 + (i % 8) * 1500;
          const phase = (i * 19) % 360;
          getValue = () => this.sine(min, max, period, phase);
        } else if (sub === 4) {
          unit = 'kW';
          description = `Power ${browseName} (${unit})`;
          const min = 5.0 + (i % 10);
          const max = 80.0 + (i % 30);
          const period = 9000 + (i % 10) * 1500;
          const phase = (i * 29) % 360;
          getValue = () => this.sine(min, max, period, phase);
        } else if (sub === 5) {
          unit = '%';
          description = `Level ${browseName} (${unit})`;
          const min = 5.0 + (i % 10);
          const max = 90.0 + (i % 10);
          const period = 10000 + (i % 8) * 2000;
          getValue = () => this.sawtooth(min, max, period);
        } else {
          unit = 'mm/s';
          description = `Vibration ${browseName} (${unit})`;
          const min = 0.2 + (i % 3) * 0.2;
          const max = 3.5 + (i % 3);
          const period = 4000 + (i % 7) * 1000;
          const phase = (i * 41) % 360;
          getValue = () => this.sine(min, max, period, phase);
        }

        namespace.addVariable({
          componentOf: parent,
          browseName,
          nodeId,
          dataType: 'Double',
          description,
          minimumSamplingInterval: 100,
          value: {
            get: () =>
              new Variant({
                dataType: DataType.Double,
                value: Math.round(getValue() * 100) / 100,
              }),
          },
        });
      } else if (kind === 'BOOLEAN') {
        // 200 Boolean variables across 3 areas
        const period = 4000 + (i % 12) * 1500;
        const offset = (i * 733) % 5000;
        namespace.addVariable({
          componentOf: parent,
          browseName,
          nodeId,
          dataType: 'Boolean',
          description: `Status ${browseName}`,
          minimumSamplingInterval: 100,
          value: {
            get: () =>
              new Variant({
                dataType: DataType.Boolean,
                value: Math.floor((Date.now() + offset) / period) % 2 === 0,
              }),
          },
        });
      } else {
        // 100 Integer variables (UInt32)
        let unit = 'pcs';
        let description = `Counter ${browseName} (${unit})`;
        let getIntValue: () => number;

        if (i <= 940) {
          unit = 'pcs';
          description = `Production ${browseName} (${unit})`;
          const rate = 1000 + (i % 5) * 500;
          getIntValue = () =>
            Math.floor((Date.now() - this.startedAt) / rate + i * 137) % 100000;
        } else if (i <= 970) {
          unit = 'batches';
          description = `Batch ${browseName} (${unit})`;
          const rate = 10000 + (i % 5) * 2000;
          getIntValue = () =>
            Math.floor((Date.now() - this.startedAt) / rate + i * 23) % 10000;
        } else {
          unit = 'cycles';
          description = `Cycle ${browseName} (${unit})`;
          const rate = 2000 + (i % 4) * 1000;
          getIntValue = () =>
            Math.floor((Date.now() - this.startedAt) / rate + i * 71) % 50000;
        }

        namespace.addVariable({
          componentOf: parent,
          browseName,
          nodeId,
          dataType: 'UInt32',
          description,
          minimumSamplingInterval: 100,
          value: {
            get: () =>
              new Variant({
                dataType: DataType.UInt32,
                value: getIntValue(),
              }),
          },
        });
      }
    }
  }

  private installLoadTags(
    namespace: ReturnType<
      NonNullable<OPCUAServer['engine']['addressSpace']>['getOwnNamespace']
    >,
    parent: Parameters<typeof namespace.addVariable>[0]['componentOf'],
    count = 50_000,
  ) {
    const groups = new Map<string, any>();
    for (let i = 1; i <= count; i++) {
      const padIndex = String(i).padStart(5, '0');
      const groupNum = Math.floor((i - 1) / 500) + 1;
      const groupName = `Group${String(groupNum).padStart(3, '0')}`;
      let groupObj = groups.get(groupName);
      if (!groupObj) {
        groupObj = namespace.addObject({
          componentOf: parent,
          browseName: groupName,
          nodeId: `ns=1;s=FineSimulator.Load.${groupName}`,
        });
        groups.set(groupName, groupObj);
      }

      const browseName = `Tag${padIndex}`;
      const nodeId = `ns=1;s=FineSimulator.Load.Tag${padIndex}`;

      if (i <= 30000) {
        const isDouble = i % 2 === 0;
        const period = 5000 + (i % 20) * 500;
        const min = 10 + (i % 50);
        const max = min + 50 + (i % 100);
        namespace.addVariable({
          componentOf: groupObj,
          browseName,
          nodeId,
          dataType: isDouble ? 'Double' : 'Float',
          minimumSamplingInterval: 100,
          value: {
            get: () =>
              new Variant({
                dataType: isDouble ? DataType.Double : DataType.Float,
                value:
                  Math.round(
                    this.sine(min, max, period, (i * 17) % 360) * 100,
                  ) / 100,
              }),
          },
        });
      } else if (i <= 40000) {
        namespace.addVariable({
          componentOf: groupObj,
          browseName,
          nodeId,
          dataType: 'Int32',
          minimumSamplingInterval: 100,
          value: {
            get: () =>
              new Variant({
                dataType: DataType.Int32,
                value:
                  (Math.floor((Date.now() - this.startedAt) / 1000) + i) %
                  10000,
              }),
          },
        });
      } else if (i <= 48000) {
        const period = 3000 + (i % 10) * 1000;
        namespace.addVariable({
          componentOf: groupObj,
          browseName,
          nodeId,
          dataType: 'Boolean',
          minimumSamplingInterval: 100,
          value: {
            get: () =>
              new Variant({
                dataType: DataType.Boolean,
                value: Math.floor(Date.now() / period) % 2 === 0,
              }),
          },
        });
      } else {
        namespace.addVariable({
          componentOf: groupObj,
          browseName,
          nodeId,
          dataType: 'String',
          minimumSamplingInterval: 100,
          value: {
            get: () =>
              new Variant({
                dataType: DataType.String,
                value: `STATUS_OK_${i}`,
              }),
          },
        });
      }
    }
  }

  private addNumber(
    namespace: ReturnType<
      NonNullable<OPCUAServer['engine']['addressSpace']>['getOwnNamespace']
    >,
    parent: Parameters<typeof namespace.addVariable>[0]['componentOf'],
    name: string,
    unit: string,
    value: () => number,
  ) {
    namespace.addVariable({
      componentOf: parent,
      browseName: name,
      nodeId: `ns=1;s=${name}`,
      dataType: 'Double',
      description: `${name} (${unit})`,
      minimumSamplingInterval: 100,
      value: {
        get: () => new Variant({ dataType: DataType.Double, value: value() }),
      },
    });
  }

  private sine(min: number, max: number, periodMs: number, phaseDeg = 0) {
    const phaseRad = (phaseDeg * Math.PI) / 180;
    const ratio =
      (Math.sin((Date.now() / periodMs) * Math.PI * 2 + phaseRad) + 1) / 2;
    return min + ratio * (max - min);
  }

  private sawtooth(min: number, max: number, periodMs: number) {
    return min + ((Date.now() % periodMs) / periodMs) * (max - min);
  }

  private toggle(periodMs: number) {
    return Math.floor(Date.now() / periodMs) % 2 === 0;
  }
}
