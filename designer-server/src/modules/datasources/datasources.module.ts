import { Module } from '@nestjs/common';
import { DatasourcesController } from './datasources.controller';
import { DatasourcesService } from './datasources.service';
import { OpcUaClientService } from './opc-ua-client.service';
@Module({
  controllers: [DatasourcesController],
  providers: [DatasourcesService, OpcUaClientService],
})
export class DatasourcesModule {}
