import { Module } from '@nestjs/common';
import { DesignerAgentController } from './designer-agent.controller';
import { DesignerAgentService } from './designer-agent.service';
import { AgentGatewayService } from './agent-gateway.service';

@Module({
  controllers: [DesignerAgentController],
  providers: [DesignerAgentService, AgentGatewayService],
  exports: [DesignerAgentService],
})
export class DesignerAgentModule {}
