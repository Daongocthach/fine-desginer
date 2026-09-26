import { Module } from '@nestjs/common';
import { ScreensModule } from '../screens/screens.module';
import { DesignerAgentController } from './designer-agent.controller';
import { DesignerAgentService } from './designer-agent.service';
import { AgentGatewayService } from './agent-gateway.service';

@Module({
  imports: [ScreensModule],
  controllers: [DesignerAgentController],
  providers: [DesignerAgentService, AgentGatewayService],
  exports: [DesignerAgentService, AgentGatewayService],
})
export class DesignerAgentModule {}
