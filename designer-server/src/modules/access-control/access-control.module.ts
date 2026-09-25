import { Module } from '@nestjs/common';
import { AccessControlService } from './access-control.service';
import { PermissionsController } from './permissions.controller';
import { RolesController } from './roles.controller';

@Module({
  controllers: [RolesController, PermissionsController],
  providers: [AccessControlService],
})
export class AccessControlModule {}
