import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { HmiModule } from '../hmi/hmi.module';
import { RuntimeModule } from '../runtime/runtime.module';
import { DatasourcesController } from './datasources.controller';
import { RuntimeTagValuesController } from './runtime-tag-values.controller';
import { DatasourcesService } from './datasources.service';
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
  imports: [AuthModule, HmiModule, RuntimeModule],
  controllers: [
    DatasourcesController,
    ProjectTagValuesController,
    RuntimeTagValuesController,
  ],
  providers: [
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
    TagMetadataCache,
    TagValuesService,
    DatasourcesService,
    InternalVariableStore,
    TagValueStore,
  ],
})
export class DatasourcesModule {}
