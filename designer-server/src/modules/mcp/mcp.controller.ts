import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { McpAuthGuard, type McpRequest } from './mcp-auth.guard';
import { handleMcpMessage } from './mcp-protocol';
import { McpToolsService } from './mcp-tools.service';

/**
 * MCP endpoint (Streamable HTTP, stateless JSON replies) for Claude Code,
 * VSCode and other MCP clients, authenticated by a personal access token.
 */
@ApiTags('MCP')
@ApiBearerAuth()
@Public()
@UseGuards(McpAuthGuard, UserThrottlerGuard)
@Throttle({ default: { limit: 300, ttl: 60_000 } })
@Controller('mcp')
export class McpController {
  constructor(private readonly tools: McpToolsService) {}

  @Post()
  @HttpCode(200)
  async message(
    @Body() body: unknown,
    @Req() request: McpRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const reply = await handleMcpMessage(body, this.tools.server(request.mcp));
    if (!reply) {
      response.status(202);
      return;
    }
    return reply;
  }

  /** No server-initiated stream and no session to end. */
  @Get()
  @Delete()
  @HttpCode(405)
  unsupported(@Res({ passthrough: true }) response: Response) {
    response.setHeader('Allow', 'POST');
    return { message: 'Method not allowed' };
  }
}
