import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { AccessTokensService } from './access-tokens.service';
import type { McpCaller } from './mcp-tools.service';

export type McpRequest = Request & { user: AuthUser; mcp: McpCaller };

/**
 * Authenticates MCP requests with a personal access token (the route is
 * `@Public()`, so the JWT guard does not run). Requests from a browser
 * origin outside CORS_ORIGINS are refused (DNS rebinding).
 */
@Injectable()
export class McpAuthGuard implements CanActivate {
  private readonly allowedOrigins: string[];

  constructor(
    private readonly tokens: AccessTokensService,
    private readonly config: ConfigService,
  ) {
    this.allowedOrigins = String(
      config.get<string>('CORS_ORIGINS', 'http://localhost:5173'),
    )
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.config.get<boolean>('MCP_ENABLED') === false)
      throw new NotFoundException();
    const request = context.switchToHttp().getRequest<McpRequest>();
    const origin = request.headers.origin;
    if (
      origin &&
      !this.allowedOrigins.includes('*') &&
      !this.allowedOrigins.includes(origin)
    )
      throw new ForbiddenException('Origin not allowed');

    const match = /^Bearer\s+(\S+)$/i.exec(request.headers.authorization ?? '');
    const auth = match ? await this.tokens.authenticate(match[1]) : null;
    if (!auth) {
      context
        .switchToHttp()
        .getResponse<Response>()
        .setHeader('WWW-Authenticate', 'Bearer realm="fine-designer-mcp"');
      throw new UnauthorizedException('Personal access token required');
    }
    request.user = auth.user;
    request.mcp = auth;
    return true;
  }
}
