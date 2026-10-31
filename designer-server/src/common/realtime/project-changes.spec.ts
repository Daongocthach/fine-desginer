import { lastValueFrom, of, throwError } from 'rxjs';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import {
  ProjectChangeEvents,
  ProjectChangesInterceptor,
  projectChangeScope,
} from './project-changes';

const projectId = '10000000-0000-4000-8000-000000000001';
const screenId = '50000000-0000-4000-8000-000000000001';

function context(request: Record<string, unknown>): ExecutionContext {
  return {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('project changes', () => {
  it.each([
    ['POST', '/api/screens', 'screens'],
    ['DELETE', '/api/screens/:id', 'screens'],
    ['PUT', '/api/screens/:id/design', 'design'],
    ['POST', '/api/tags/bulk', 'tags'],
    ['PATCH', '/api/projects/:projectId/symbols/:id', 'symbols'],
    ['PUT', '/api/projects/:projectId/languages', 'localization'],
    ['POST', '/api/projects/:projectId/translations/ai', 'localization'],
    ['PATCH', '/api/projects/:id', 'project'],
    ['POST', '/api/projects/:id/publish', 'project'],
    ['DELETE', '/api/projects/:projectId/datasources/:id', 'datasources'],
    ['POST', '/api/projects/:projectId/runtime/roles', 'runtime'],
  ])('%s %s changes %s', (method, path, scope) => {
    expect(projectChangeScope(method, path)).toBe(scope);
  });

  it.each([
    ['GET', '/api/tags'],
    ['POST', '/api/projects'],
    ['POST', '/api/projects/:projectId/datasources/:id/test-connection'],
    ['POST', '/api/projects/:projectId/datasources/:id/read'],
    ['POST', '/api/projects/:projectId/tag-values/write'],
    ['POST', '/api/projects/:projectId/components/validate'],
    ['POST', '/api/designer-agent/screens/:id/chat'],
    ['POST', '/api/projects/:projectId/assets/models/uploads'],
    [
      'PUT',
      '/api/projects/:projectId/assets/models/uploads/:uploadId/chunks/:index',
    ],
    [
      'POST',
      '/api/projects/:projectId/assets/models/uploads/:uploadId/complete',
    ],
  ])('%s %s changes nothing', (method, path) => {
    expect(projectChangeScope(method, path)).toBeNull();
  });

  it('emits after a successful write only, with the project from the guard', async () => {
    const events = new ProjectChangeEvents();
    const listener = jest.fn();
    events.onChange(listener);
    const interceptor = new ProjectChangesInterceptor(events);
    const request = {
      method: 'PATCH',
      route: { path: '/api/screens/:id' },
      params: { id: screenId },
      projectId,
    };
    const ok: CallHandler = { handle: () => of({}) };
    await lastValueFrom(interceptor.intercept(context(request), ok));
    expect(listener).toHaveBeenCalledWith({
      projectId,
      scope: 'screens',
      screenId,
    });

    listener.mockClear();
    const failing: CallHandler = {
      handle: () => throwError(() => new Error('nope')),
    };
    await expect(
      lastValueFrom(interceptor.intercept(context(request), failing)),
    ).rejects.toThrow('nope');
    expect(listener).not.toHaveBeenCalled();
  });

  it('falls back to the :projectId route param', async () => {
    const events = new ProjectChangeEvents();
    const listener = jest.fn();
    events.onChange(listener);
    const request = {
      method: 'POST',
      route: { path: '/api/projects/:projectId/code' },
      params: { projectId },
    };
    await lastValueFrom(
      new ProjectChangesInterceptor(events).intercept(context(request), {
        handle: () => of({}),
      }),
    );
    expect(listener).toHaveBeenCalledWith({
      projectId,
      scope: 'code',
      screenId: undefined,
    });
  });
});
