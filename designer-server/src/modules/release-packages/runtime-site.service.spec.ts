import type { Request, Response } from 'express';
import { PrismaService } from '../../database/prisma.service';
import { ReleasesService } from '../hmi/releases.service';
import { ReleaseStorage } from './release-storage';
import { RuntimeSiteService } from './runtime-site.service';

describe('RuntimeSiteService - Port middleware', () => {
  let service: RuntimeSiteService;
  let prisma: { project: { findUnique: jest.Mock } };
  let entrySpy: jest.SpyInstance;

  beforeEach(() => {
    prisma = {
      project: {
        findUnique: jest.fn(),
      },
    };
    const releases = {} as ReleasesService;
    const storage = {} as ReleaseStorage;
    service = new RuntimeSiteService(
      prisma as unknown as PrismaService,
      releases,
      storage,
    );
    entrySpy = jest.spyOn(service, 'entry').mockImplementation((_projectId, res) => {
      res.status(200).send('<html>entry</html>');
      return Promise.resolve();
    });
  });

  const mockRes = () => {
    const res: Partial<Response> & {
      statusCode?: number;
      headers: Record<string, string>;
      body?: string;
    } = {
      headers: {},
      status: jest.fn(function (code: number) {
        res.statusCode = code;
        return res as Response;
      }),
      type: jest.fn(function (val: string) {
        res.headers['Content-Type'] = val;
        return res as Response;
      }),
      setHeader: jest.fn(function (k: string, v: string) {
        res.headers[k] = v;
        return res as Response;
      }),
      removeHeader: jest.fn(function (k: string) {
        delete res.headers[k];
      }),
      send: jest.fn(function (body: string) {
        res.body = body;
        return res as Response;
      }),
    };
    return res as unknown as Response & {
      statusCode?: number;
      headers: Record<string, string>;
      body?: string;
    };
  };

  it('passes through when X-Fine-Runtime-Port is absent', async () => {
    const req = {
      headers: {},
      path: '/',
      method: 'GET',
    } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await service.handlePortRequest(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(prisma.project.findUnique).not.toHaveBeenCalled();
    expect(entrySpy).not.toHaveBeenCalled();
  });

  it('passes through when X-Fine-Runtime-Port is invalid', async () => {
    const req = {
      headers: { 'x-fine-runtime-port': 'not-a-number' },
      path: '/',
      method: 'GET',
    } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await service.handlePortRequest(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(prisma.project.findUnique).not.toHaveBeenCalled();
  });

  it('passes through for bypass paths (/api, /uploads, /runtime, /runtime-releases, /runtime-template)', async () => {
    const bypassPaths = [
      '/api',
      '/api/projects',
      '/api/tag-values/ws',
      '/uploads/img.png',
      '/runtime',
      '/runtime/p-1',
      '/runtime-releases/p-1/r-1/bundle.js',
      '/runtime-template/index.html',
    ];

    for (const path of bypassPaths) {
      const req = {
        headers: { 'x-fine-runtime-port': '9001' },
        path,
        method: 'GET',
      } as unknown as Request;
      const res = mockRes();
      const next = jest.fn();

      await service.handlePortRequest(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(prisma.project.findUnique).not.toHaveBeenCalled();
    }
  });

  it('serves runtime entry for GET request on runtime port when project is found', async () => {
    prisma.project.findUnique.mockResolvedValue({ id: 'p-alpha' });
    const req = {
      headers: { 'x-fine-runtime-port': '9001' },
      path: '/',
      method: 'GET',
    } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await service.handlePortRequest(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(prisma.project.findUnique).toHaveBeenCalledWith({
      where: { runtimePort: 9001 },
      select: { id: true },
    });
    expect(entrySpy).toHaveBeenCalledWith('p-alpha', res, true);
  });

  it('serves runtime entry for deep screen routes on runtime port (e.g. /screen-overview)', async () => {
    prisma.project.findUnique.mockResolvedValue({ id: 'p-alpha' });
    const req = {
      headers: { 'x-fine-runtime-port': '9001' },
      path: '/screen-overview',
      method: 'GET',
    } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await service.handlePortRequest(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(entrySpy).toHaveBeenCalledWith('p-alpha', res, true);
  });

  it('returns 404 HTML when no project is assigned to the runtime port', async () => {
    prisma.project.findUnique.mockResolvedValue(null);
    const req = {
      headers: { 'x-fine-runtime-port': '9001' },
      path: '/',
      method: 'GET',
    } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await service.handlePortRequest(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(entrySpy).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(404);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.headers['Content-Type']).toContain('text/html');
    expect(res.body).toContain('Cổng này chưa gắn với project nào.');
  });

  it('returns 404 for non-GET/HEAD methods on runtime port routes', async () => {
    const req = {
      headers: { 'x-fine-runtime-port': '9001' },
      path: '/',
      method: 'POST',
    } as unknown as Request;
    const res = mockRes();
    const next = jest.fn();

    await service.handlePortRequest(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(404);
    expect(entrySpy).not.toHaveBeenCalled();
  });

  it('portMiddleware returns a middleware function that invokes handlePortRequest', () => {
    const middleware = service.portMiddleware();
    expect(typeof middleware).toBe('function');
    const req = { headers: {} } as Request;
    const res = mockRes();
    const next = jest.fn();

    middleware(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('lets the runtime entry be embedded in frames of other origins', async () => {
    entrySpy.mockRestore();
    const svc = service as unknown as {
      releases: { activeId: jest.Mock };
      templateIndex: jest.Mock;
    };
    svc.releases = { activeId: jest.fn().mockResolvedValue(null) };
    svc.templateIndex = jest.fn().mockResolvedValue('<html>runtime</html>');
    const res = mockRes();
    res.headers['X-Frame-Options'] = 'SAMEORIGIN';

    await service.entry('00000000-0000-4000-8000-000000000001', res, true);

    expect(res.statusCode).toBe(200);
    expect(res.headers['X-Frame-Options']).toBeUndefined();
    expect(res.headers['Content-Security-Policy']).toContain('frame-ancestors *');
  });
});
