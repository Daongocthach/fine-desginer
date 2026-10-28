import {
  CallHandler,
  ExecutionContext,
  Global,
  Injectable,
  Module,
  NestInterceptor,
} from '@nestjs/common';
import { EventEmitter } from 'node:events';
import type { Request } from 'express';
import { Observable, tap } from 'rxjs';

/**
 * Part of a project that changed. Open designers of the project refetch the
 * data of that part (see the web's `project-changes.utils.ts`).
 */
export type ProjectChangeScope =
  | 'project'
  | 'screens'
  | 'design'
  | 'tags'
  | 'datasources'
  | 'symbols'
  | 'code'
  | 'localization'
  | 'members'
  | 'runtime'
  | 'database-connections'
  | 'library'
  | 'widgets'
  /** A user's pending MCP draft of a screen (sent to that user only). */
  | 'agent-drafts';

export interface ProjectChangeEvent {
  projectId: string;
  scope: ProjectChangeScope;
  /** Screen addressed by the route, when there is one. */
  screenId?: string;
  /** Only this user's editors are told (personal data such as drafts). */
  userId?: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Write routes and the part of the project they change, matched against the
 * Express route pattern (below `/api`). Writes that change no stored data
 * (connection tests, reads, tag writes to the PLC, AI chat) are absent.
 * Design saves are relayed by the collaboration socket's `saved` message;
 * they are listed so the screen list (names) refreshes elsewhere.
 */
const ROUTE_SCOPES: Array<[RegExp, ProjectChangeScope]> = [
  [/^\/screens\/:id\/(design|document)$/, 'design'],
  [/^\/screens\/:id\/assets\//, 'library'],
  [/^\/screens(\/:id)?$/, 'screens'],
  [/^\/tags(\/bulk|\/:id)?$/, 'tags'],
  // Replacing a tag rewrites screens: open designers reload their design.
  [/^\/projects\/:projectId\/tag-usages\/replace$/, 'design'],
  [/^\/projects\/:projectId\/tags\/:tagId\/monitoring$/, 'tags'],
  [/^\/projects\/:projectId\/datasources(\/:id)?$/, 'datasources'],
  [/^\/projects\/:projectId\/symbols(\/:id)?$/, 'symbols'],
  [/^\/projects\/:projectId\/code(\/:id)?$/, 'code'],
  [/^\/projects\/:projectId\/(languages|translations)(\/ai)?$/, 'localization'],
  [/^\/projects\/:projectId\/members(\/:memberId)?$/, 'members'],
  [/^\/projects\/:projectId\/runtime\//, 'runtime'],
  [
    /^\/projects\/:projectId\/database-connections(\/:connectionId)?$/,
    'database-connections',
  ],
  [
    // A chunked model upload stores the model after /complete returns; the service emits that change.
    /^\/projects\/:projectId\/(components|assets|releases)(?!\/?(resolve|validate)$)(?!\/models\/uploads(\/:uploadId(\/chunks\/:index|\/complete)?)?$)/,
    'library',
  ],
  [/^\/projects\/:id(\/publish|\/thumbnail)?$/, 'project'],
  [/^\/(widgets|widget-bindings|widget-actions)(\/:id)?$/, 'widgets'],
];

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Scope of a write route, or null when it does not change project data. */
export function projectChangeScope(
  method: string,
  routePath: string,
): ProjectChangeScope | null {
  if (!WRITE_METHODS.has(method.toUpperCase())) return null;
  const path = routePath.replace(/^\/api(?=\/)/, '');
  for (const [pattern, scope] of ROUTE_SCOPES)
    if (pattern.test(path)) return scope;
  return null;
}

const CHANGED = 'changed';

/** In-process notifications about changed project data. */
@Injectable()
export class ProjectChangeEvents {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(0);
  }

  emit(event: ProjectChangeEvent): void {
    this.emitter.emit(CHANGED, event);
  }

  onChange(listener: (event: ProjectChangeEvent) => void): () => void {
    this.emitter.on(CHANGED, listener);
    return () => this.emitter.off(CHANGED, listener);
  }
}

type ProjectRequest = Request & { projectId?: string };

/**
 * After every successful write to project data, tells open designers of the
 * project which part changed. The project comes from ProjectAccessGuard (it
 * resolves resource routes like /tags/:id) or the route's `:projectId`.
 */
@Injectable()
export class ProjectChangesInterceptor implements NestInterceptor {
  constructor(private readonly events: ProjectChangeEvents) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<ProjectRequest>();
    const routePath = (request.route as { path?: string } | undefined)?.path;
    const scope = routePath
      ? projectChangeScope(request.method, routePath)
      : null;
    if (!scope) return next.handle();
    return next.handle().pipe(
      tap(() => {
        const params = request.params ?? {};
        const projectId = request.projectId ?? uuid(params.projectId);
        if (!projectId) return;
        const screenId = routePath?.includes('/screens')
          ? uuid(params.id)
          : undefined;
        this.events.emit({ projectId, scope, screenId });
      }),
    );
  }
}

function uuid(value: unknown): string | undefined {
  return typeof value === 'string' && UUID_PATTERN.test(value)
    ? value
    : undefined;
}

@Global()
@Module({
  providers: [ProjectChangeEvents, ProjectChangesInterceptor],
  exports: [ProjectChangeEvents, ProjectChangesInterceptor],
})
export class ProjectChangesModule {}
