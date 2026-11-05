import { renderPreview, RenderPreview } from './tools/render-preview';
import { Module } from '@nestjs/common';
import { ScreensModule } from '../screens/screens.module';
import { TagsModule } from '../tags/tags.module';
import { DesignerAgentController } from './designer-agent.controller';
import { DesignerAgentService } from './designer-agent.service';
import { AgentGatewayService } from './agent-gateway.service';
import { AgentConversationsService } from './agent-conversations.service';

@Module({
  imports: [ScreensModule, TagsModule],
  controllers: [DesignerAgentController],
  providers: [
    { provide: RenderPreview, useValue: renderPreview },
    DesignerAgentService,
    AgentGatewayService,
    AgentConversationsService,
  ],
  exports: [DesignerAgentService, AgentGatewayService],
})
export class DesignerAgentModule {}
