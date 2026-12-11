import { Module } from '@nestjs/common';
import { DatasourcesModule } from '../datasources/datasources.module';
import { RuntimeModule } from '../runtime/runtime.module';
import { AlarmsService } from './alarms.service';
import {
  MonitoringController,
  RuntimeMonitoringController,
} from './monitoring.controller';
import { MonitoringService } from './monitoring.service';

/** Alarm engine, historian and their APIs. */
@Module({
  imports: [DatasourcesModule, RuntimeModule],
  controllers: [MonitoringController, RuntimeMonitoringController],
  providers: [MonitoringService, AlarmsService],
  exports: [AlarmsService],
})
export class MonitoringModule {}
