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

  private sine(min: number, max: number, periodMs: number) {
    const ratio = (Math.sin((Date.now() / periodMs) * Math.PI * 2) + 1) / 2;
    return min + ratio * (max - min);
  }

  private sawtooth(min: number, max: number, periodMs: number) {
    return min + ((Date.now() % periodMs) / periodMs) * (max - min);
  }

  private toggle(periodMs: number) {
    return Math.floor(Date.now() / periodMs) % 2 === 0;
  }
}
