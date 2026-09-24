import { Module } from '@nestjs/common';
import { DesignerAgentController } from './designer-agent.controller';
import { DesignerAgentService } from './designer-agent.service';

@Module({
  controllers: [DesignerAgentController],
  providers: [DesignerAgentService],
  exports: [DesignerAgentService],
})
export class DesignerAgentModule {}
