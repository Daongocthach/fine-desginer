import {
  BadRequestException,
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import type { RuntimeViewer } from './runtime-viewer.interface';
import { RuntimeViewerService } from './runtime-viewer.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RuntimeRequest = Request & { runtimeViewer?: RuntimeViewer };

/**
 * Guard of the runtime data routes (`/runtime/:projectId/...`). Those routes
 * are `@Public()` for the global designer guard; this guard decides access by
 * the runtime token (or its absence) and sets `request.runtimeViewer`.
 */
@Injectable()
export class RuntimeViewerGuard implements CanActivate {
  constructor(private readonly viewers: RuntimeViewerService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RuntimeRequest>();
    const projectId = request.params.projectId;
    if (typeof projectId !== 'string' || !UUID.test(projectId))
      throw new BadRequestException('Invalid project id');
    const header = request.get('authorization');
    const token = header?.startsWith('Bearer ')
      ? header.slice(7).trim() || undefined
      : undefined;
    request.runtimeViewer = await this.viewers.resolve(projectId, token);
    return true;
  }
}

export const CurrentRuntimeViewer = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => {
    const viewer = context
      .switchToHttp()
      .getRequest<RuntimeRequest>().runtimeViewer;
    if (!viewer) throw new Error('RuntimeViewerGuard is missing on this route');
    return viewer;
  },
);
