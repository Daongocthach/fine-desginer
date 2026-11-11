import { Module } from '@nestjs/common';
import { HttpApiClient } from './http-api/http-api.client';
import { HttpApiAuthService } from './http-api/http-api-auth.service';
import { HttpApiTokenReader } from './http-api/http-api-token-reader.service';
import { RuntimeHttpApiController } from './runtime-http-api.controller';
import { ConfigService } from '@nestjs/config';
import { DatabaseConnectionsModule } from '../database-connections/database-connections.module';
import { DatabaseQueryService } from '../database-connections/query/database-query.service';
import { AuthModule } from '../auth/auth.module';
import { HmiModule } from '../hmi/hmi.module';
import { RuntimeModule } from '../runtime/runtime.module';
import { DatasourcesController } from './datasources.controller';
import { RuntimeTagValuesController } from './runtime-tag-values.controller';
import { DatasourceDiagnosticsService } from './datasource-diagnostics.service';
import { DatasourcesService } from './datasources.service';
import {
  DatasourceDrivers,
  DRIVER_CLIENTS,
  type DriverClients,
} from './drivers/datasource-drivers';
import { InternalVariableStore } from './internal/internal-variable-store.service';
import { ModbusClientService } from './modbus/modbus-client.service';
import { ModbusService } from './modbus/modbus.service';
import { MqttClientService } from './mqtt/mqtt-client.service';
import { NodeValuesGateway } from './node-values.gateway';
import { OpcUaClientService } from './opc-ua-client.service';
import { OpcUaSimulatorService } from './opc-ua-simulator.service';
import { TagMetadataCache } from './tag-metadata-cache.service';
import { TagValueCollector } from './tag-value-collector.service';
import { TagValueStore } from './tag-value-store.service';
import { ProjectTagValuesController } from './tag-values.controller';
import { TagValuesGateway } from './tag-values.gateway';
import { TagValuesHub } from './tag-values-hub.service';
import { TagValuesService } from './tag-values.service';
import { TagWriteService } from './tag-write.service';

@Module({
  imports: [AuthModule, HmiModule, RuntimeModule, DatabaseConnectionsModule],
  controllers: [
    DatasourcesController,
    ProjectTagValuesController,
    RuntimeTagValuesController,
    RuntimeHttpApiController,
  ],
  providers: [
    {
      provide: DRIVER_CLIENTS,
      inject: [
        OpcUaClientService,
        ModbusClientService,
        ModbusService,
        MqttClientService,
        InternalVariableStore,
        ConfigService,
        DatabaseQueryService,
        HttpApiClient,
        HttpApiTokenReader,
      ],
      useFactory: (
        opcUa: OpcUaClientService,
        modbus: ModbusClientService,
        modbusService: ModbusService,
        mqtt: MqttClientService,
        variables: InternalVariableStore,
        config: ConfigService,
        database: DatabaseQueryService,
        http: HttpApiClient,
        httpTokens: HttpApiTokenReader,
      ): DriverClients => ({
        opcUa,
        database,
        http,
        httpTokens,
        opcUaSubscriptions:
          config.get<boolean>('OPC_UA_SUBSCRIPTIONS_ENABLED') ?? true,
        modbus,
        modbusService,
        mqtt,
        variables,
        enabled: config.get<string[]>('ENABLED_DRIVERS'),
      }),
    },
    DatasourceDrivers,
    HttpApiClient,
    HttpApiTokenReader,
    HttpApiAuthService,
    DatasourceDiagnosticsService,
    DatasourcesService,
    ModbusClientService,
    ModbusService,
    MqttClientService,
    OpcUaClientService,
    OpcUaSimulatorService,
    TagMetadataCache,
    TagValueStore,
    InternalVariableStore,
    TagValueCollector,
    TagValuesService,
    TagWriteService,
    TagValuesHub,
    TagValuesGateway,
    NodeValuesGateway,
  ],
  exports: [
    DatasourceDrivers,
    TagMetadataCache,
    TagValuesService,
    DatasourcesService,
    InternalVariableStore,
    TagValueStore,
    TagWriteService,
    HttpApiClient,
    HttpApiAuthService,
  ],
})
export class DatasourcesModule {}
