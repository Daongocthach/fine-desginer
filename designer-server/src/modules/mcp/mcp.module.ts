import { Module } from '@nestjs/common';
import { DesignerAgentModule } from '../designer-agent/designer-agent.module';
import { AccessTokensController } from './access-tokens.controller';
import { AccessTokensService } from './access-tokens.service';
import { McpAuthGuard } from './mcp-auth.guard';
import { McpController } from './mcp.controller';
import { McpDraftsController } from './mcp-drafts.controller';
import { McpToolsService } from './mcp-tools.service';

/** MCP endpoint and the personal access tokens that open it. */
@Module({
  imports: [DesignerAgentModule],
  controllers: [AccessTokensController, McpController, McpDraftsController],
  providers: [AccessTokensService, McpToolsService, McpAuthGuard],
})
export class McpModule {}
