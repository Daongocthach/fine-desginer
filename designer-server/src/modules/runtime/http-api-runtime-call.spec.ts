import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RuntimeController } from './runtime.controller';
import { RuntimePublicationService } from './runtime-publication.service';
import { RuntimeLoginService } from './runtime-login.service';
import { HttpApiClient } from '../datasources/http-api/http-api.client';

describe('POST HTTP API call (runtime)', () => {
  const projectId = '10000000-0000-4000-8000-000000000001';
  let access: { assertPublished: jest.Mock };
  let prisma: { datasource: { findFirst: jest.Mock } };
  let http: { send: jest.Mock };
  let controller: RuntimeController;

  const datasource = {
    id: 'ds-1',
    projectId,
    name: 'running_products',
    type: 'HTTP_API',
    config: { url: 'https://factory.local/api/{{id}}' },
  };
  const answer = (status: number, body: string) => ({
    success: true,
    status,
    statusText: '',
    durationMs: 1,
    headers: {},
    body,
    truncated: false,
    ...(body !== '' ? { json: JSON.parse(body) as unknown } : {}),
  });

  beforeEach(() => {
    access = {
      assertPublished: jest.fn(),
    };
    prisma = {
      datasource: {
        findFirst: jest.fn(),
      },
    };
    http = {
      send: jest.fn(),
    };
    controller = new RuntimeController(
      access as unknown as RuntimePublicationService,
      prisma as unknown as PrismaService,
      {} as RuntimeLoginService,
      http as unknown as HttpApiClient,
    );
  });

  it('blocks request when runtime project is not published', async () => {
    access.assertPublished!.mockRejectedValue(
      new NotFoundException('No active release for project'),
    );

    await expect(
      controller.callHttpApi(projectId, { name: 'running_products' }),
    ).rejects.toThrow('No active release for project');
    expect(prisma.datasource.findFirst).not.toHaveBeenCalled();
    expect(http.send).not.toHaveBeenCalled();
  });

  it('throws 404 with message when datasource is not found in published project', async () => {
    access.assertPublished!.mockResolvedValue(undefined);
    prisma.datasource.findFirst.mockResolvedValue(null);

    await expect(
      controller.callHttpApi(projectId, { name: 'nonexistent' }),
    ).rejects.toThrow('HTTP API "nonexistent" not found');
  });

  it('returns 200 with { success: true, data, status } when published and the call succeeds', async () => {
    access.assertPublished!.mockResolvedValue(undefined);
    const rawData = { products: ['A', 'B'] };
    prisma.datasource.findFirst.mockResolvedValue(datasource);
    http.send!.mockResolvedValue(answer(200, JSON.stringify(rawData)));

    const result = await controller.callHttpApi(projectId, {
      name: 'running_products',
    });

    expect(access.assertPublished).toHaveBeenCalledWith(projectId);
    expect(prisma.datasource.findFirst).toHaveBeenCalledWith({
      where: { projectId, type: 'HTTP_API', name: 'running_products' },
    });
    expect(http.send).toHaveBeenCalledWith(datasource.config, {});
    expect(result).toEqual({ success: true, data: rawData, status: 200 });
  });

  it('passes vars to the saved request', async () => {
    access.assertPublished!.mockResolvedValue(undefined);
    prisma.datasource.findFirst.mockResolvedValue(datasource);
    http.send!.mockResolvedValue(answer(200, '{"ok":true}'));

    await controller.callHttpApi(projectId, {
      name: 'running_products',
      vars: { id: 'a b' },
    });

    expect(http.send).toHaveBeenCalledWith(datasource.config, { id: 'a b' });
  });

  it('returns { success: false, status, message } for a non-2xx answer', async () => {
    access.assertPublished!.mockResolvedValue(undefined);
    prisma.datasource.findFirst.mockResolvedValue(datasource);
    http.send!.mockResolvedValue(answer(404, '{"error":"private"}'));

    const result = await controller.callHttpApi(projectId, {
      name: 'running_products',
    });

    expect(result).toEqual({
      success: false,
      message: 'HTTP 404',
      status: 404,
    });
    expect(JSON.stringify(result)).not.toContain('private');
  });

  it('returns { success: false, message } when the call fails safely', async () => {
    access.assertPublished!.mockResolvedValue(undefined);
    prisma.datasource.findFirst.mockResolvedValue(datasource);
    http.send!.mockResolvedValue({
      success: false,
      message: 'request timeout',
      durationMs: 10000,
    });

    const result = await controller.callHttpApi(projectId, {
      name: 'running_products',
    });

    expect(result).toEqual({ success: false, message: 'request timeout' });
  });

  it('returns a failed call for a missing variable', async () => {
    access.assertPublished!.mockResolvedValue(undefined);
    prisma.datasource.findFirst.mockResolvedValue(datasource);
    http.send!.mockRejectedValue(
      new BadRequestException('missing variable "id"'),
    );

    const result = await controller.callHttpApi(projectId, {
      name: 'running_products',
    });

    expect(result).toEqual({
      success: false,
      message: 'missing variable "id"',
    });
  });
});
