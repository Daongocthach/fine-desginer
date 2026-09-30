import { Module } from '@nestjs/common';
import { DatasourcesController } from './datasources.controller';
import { DatasourcesService } from './datasources.service';
import { OpcUaClientService } from './opc-ua-client.service';
import { OpcUaSimulatorService } from './opc-ua-simulator.service';
import { TagValueCollector } from './tag-value-collector.service';
import { TagValueStore } from './tag-value-store.service';
import { ProjectTagValuesController } from './tag-values.controller';
import { TagValuesService } from './tag-values.service';
@Module({
  controllers: [DatasourcesController, ProjectTagValuesController],
  providers: [
    DatasourcesService,
    OpcUaClientService,
    OpcUaSimulatorService,
    TagValueStore,
    TagValueCollector,
    TagValuesService,
  ],
})
export class DatasourcesModule {}
