import { Module } from '@nestjs/common';
import {
  DatasourcesController,
  ProjectDatasourcesController,
} from './datasources.controller';
import { DatasourcesService } from './datasources.service';
import { OpcUaClientService } from './opc-ua-client.service';
import { OpcUaSimulatorService } from './opc-ua-simulator.service';
@Module({
  controllers: [DatasourcesController, ProjectDatasourcesController],
  providers: [DatasourcesService, OpcUaClientService, OpcUaSimulatorService],
})
export class DatasourcesModule {}
