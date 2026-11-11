import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { BadRequestException } from '@nestjs/common';
import { PROJECT_ACCESS_KEY } from '../../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../../common/enums/project-permission.enum';
import { UserThrottlerGuard } from '../../../common/guards/user-throttler.guard';
import { DatasourcesController } from '../datasources.controller';
import { DatasourcesService } from '../datasources.service';
import { DatasourceDiagnosticsService } from '../datasource-diagnostics.service';
import { PrismaService } from '../../../database/prisma.service';
import { TagWriteService } from '../tag-write.service';
import { HttpApiAuthService } from './http-api-auth.service';
import { HttpApiTokenReader } from './http-api-token-reader.service';
import { HttpApiClient } from './http-api.client';
import { httpApiCallResponse } from './http-api-call';

jest.mock('../opc-ua-client.service', () => ({ OpcUaClientService: class {} }));

describe('POST HTTP API call (designer)', () => {
  const projectId = '10000000-0000-4000-8000-000000000001';
  const datasource = {
    id: 'ds-1',
    projectId,
    name: 'running_products',
    type: 'HTTP_API',
    config: { url: 'https://factory.local/api/{{id}}' },
  } as any;
  let prisma: { datasource: { findFirst: jest.Mock } };
  let http: { send: jest.Mock };
  let controller: DatasourcesController;

  const ok = (body: string, status = 200) => ({
    success: true,
    status,
    statusText: '',
    durationMs: 1,
    headers: {},
    body,
    truncated: false,
    ...(body !== '' ? { json: safeParse(body) } : {}),
  });
  const safeParse = (text: string) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  };

  beforeEach(() => {
    prisma = {
      datasource: { findFirst: jest.fn().mockResolvedValue(datasource) },
    };
    http = { send: jest.fn() };
    const auth = new HttpApiAuthService(
      prisma as unknown as PrismaService,
      http as unknown as HttpApiClient,
      { writeVariable: jest.fn() } as unknown as TagWriteService,
      {
        read: jest.fn().mockResolvedValue(null),
      } as unknown as HttpApiTokenReader,
    );
    controller = new DatasourcesController(
      {} as DatasourcesService,
      {} as DatasourceDiagnosticsService,
      http as unknown as HttpApiClient,
      auth,
    );
  });

  it('uses ProjectPermission.VIEW and returns HTTP 200', () => {
    expect(Reflect.getMetadata(PROJECT_ACCESS_KEY, controller.call)).toEqual({
      permission: ProjectPermission.VIEW,
      resource: 'project',
    });
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, controller.call)).toBe(200);
  });

  it('returns { success: true, data, status } on 2xx JSON', async () => {
    const rawData = { items: [1, 2, 3] };
    http.send.mockResolvedValue(ok(JSON.stringify(rawData)));

    const result = await controller.call(projectId, {
      name: 'running_products',
    });

    expect(prisma.datasource.findFirst).toHaveBeenCalledWith({
      where: { projectId, type: 'HTTP_API', name: 'running_products' },
    });
    expect(http.send).toHaveBeenCalledWith(datasource.config, {}, {});
    expect(result).toEqual({ success: true, data: rawData, status: 200 });
  });

  it('applies vars to the saved request', async () => {
    http.send.mockResolvedValue(ok('{"ok":true}'));

    await controller.call(projectId, {
      name: 'running_products',
      vars: { id: 42 },
    });

    expect(http.send).toHaveBeenCalledWith(datasource.config, { id: 42 }, {});
  });

  it('returns the text body as data on a non-JSON 2xx and null when empty', async () => {
    http.send.mockResolvedValueOnce(ok('plain text'));
    expect(
      await controller.call(projectId, { name: 'running_products' }),
    ).toEqual({
      success: true,
      data: 'plain text',
      status: 200,
    });
    http.send.mockResolvedValueOnce(ok('', 204));
    expect(
      await controller.call(projectId, { name: 'running_products' }),
    ).toEqual({
      success: true,
      data: null,
      status: 204,
    });
  });

  it('returns { success: false, message, status } for a non-2xx answer', async () => {
    http.send.mockResolvedValue(ok('{"error":"x"}', 500));

    const result = await controller.call(projectId, {
      name: 'running_products',
    });

    expect(result).toEqual({
      success: false,
      message: 'HTTP 500',
      status: 500,
    });
  });

  it('returns { success: false, message } for transport failures', async () => {
    http.send.mockResolvedValue({
      success: false,
      message: 'request timeout',
      durationMs: 10000,
    });

    const result = await controller.call(projectId, {
      name: 'running_products',
    });

    expect(result).toEqual({ success: false, message: 'request timeout' });
  });

  it('returns a failed call for a missing variable instead of an error status', async () => {
    http.send.mockRejectedValue(
      new BadRequestException('missing variable "id"'),
    );

    const result = await controller.call(projectId, {
      name: 'running_products',
    });

    expect(result).toEqual({
      success: false,
      message: 'missing variable "id"',
    });
  });

  it('throws NotFoundException when datasource is not found', async () => {
    prisma.datasource.findFirst.mockResolvedValue(null);

    await expect(
      controller.call(projectId, { name: 'missing' }),
    ).rejects.toThrow('HTTP API "missing" not found');
  });

  describe('POST HTTP API send', () => {
    it('uses EDIT permission, is throttled per user and returns HTTP 200', () => {
      expect(Reflect.getMetadata(PROJECT_ACCESS_KEY, controller.send)).toEqual({
        permission: ProjectPermission.EDIT,
        resource: 'project',
      });
      expect(Reflect.getMetadata(HTTP_CODE_METADATA, controller.send)).toBe(
        200,
      );
      expect(Reflect.getMetadata('__guards__', controller.send)).toEqual([
        UserThrottlerGuard,
      ]);
    });

    it('sends the edited request with vars applied and returns the raw answer', async () => {
      const answer = ok('{"id":5}', 201);
      http.send.mockResolvedValue(answer);

      const result = await controller.send(projectId, {
        url: 'https://factory.local/api/{{id}}',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: '{"a":{{a}}}',
        vars: { id: 5, a: 1 },
      } as never);

      expect(http.send).toHaveBeenCalledWith(
        {
          url: 'https://factory.local/api/{{id}}',
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: '{"a":{{a}}}',
        },
        { id: 5, a: 1 },
        {},
      );
      expect(result).toBe(answer);
    });
  });
});

describe('httpApiCallResponse', () => {
  it('maps 2xx JSON, text and empty answers', () => {
    expect(
      httpApiCallResponse({
        success: true,
        status: 200,
        statusText: 'OK',
        durationMs: 1,
        headers: {},
        body: '[1]',
        json: [1],
        truncated: false,
      }),
    ).toEqual({ success: true, data: [1], status: 200 });
    expect(
      httpApiCallResponse({
        success: true,
        status: 200,
        statusText: 'OK',
        durationMs: 1,
        headers: {},
        body: '',
        truncated: false,
      }),
    ).toEqual({ success: true, data: null, status: 200 });
  });
});
