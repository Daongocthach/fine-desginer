import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RuntimeController } from './runtime.controller';
import { RuntimePublicationService } from './runtime-publication.service';
import { RuntimeLoginService } from './runtime-login.service';
import { HttpApiClient } from '../datasources/http-api/http-api.client';

describe('POST HTTP API call (runtime)', () => {
  const projectId = '10000000-0000-4000-8000-000000000001';
  let access: { assertPublished: jest.Mock };
  let prisma: { datasource: { findFirst: jest.Mock } };
  let http: { fetchJson: jest.Mock };
  let controller: RuntimeController;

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
      fetchJson: jest.fn(),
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
    expect(http.fetchJson).not.toHaveBeenCalled();
  });

  it('throws 404 with message when datasource is not found in published project', async () => {
    access.assertPublished!.mockResolvedValue(undefined);
    prisma.datasource.findFirst.mockResolvedValue(null);

    await expect(
      controller.callHttpApi(projectId, { name: 'nonexistent' }),
    ).rejects.toThrow('HTTP API "nonexistent" not found');
  });

  it('returns 200 with { success: true, data } when published and fetch succeeds', async () => {
    access.assertPublished!.mockResolvedValue(undefined);
    const rawData = { products: ['A', 'B'] };
    prisma.datasource.findFirst.mockResolvedValue({
      id: 'ds-1',
      projectId,
      name: 'running_products',
      type: 'HTTP_API',
      config: { url: 'https://factory.local/api' },
    });
    http.fetchJson!.mockResolvedValue({ success: true, json: rawData });

    const result = await controller.callHttpApi(projectId, {
      name: 'running_products',
    });

    expect(access.assertPublished).toHaveBeenCalledWith(projectId);
    expect(prisma.datasource.findFirst).toHaveBeenCalledWith({
      where: { projectId, type: 'HTTP_API', name: 'running_products' },
    });
    expect(http.fetchJson).toHaveBeenCalledWith({
      url: 'https://factory.local/api',
    });
    expect(result).toEqual({ success: true, data: rawData });
  });

  it('returns 200 with { success: false, message } when fetch fails safely', async () => {
    access.assertPublished!.mockResolvedValue(undefined);
    prisma.datasource.findFirst.mockResolvedValue({
      id: 'ds-1',
      projectId,
      name: 'running_products',
      type: 'HTTP_API',
      config: { url: 'https://factory.local/api' },
    });
    http.fetchJson!.mockResolvedValue({
      success: false,
      message: 'request timeout',
    });

    const result = await controller.callHttpApi(projectId, {
      name: 'running_products',
    });

    expect(result).toEqual({ success: false, message: 'request timeout' });
  });
});
