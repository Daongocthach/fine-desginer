import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { NotFoundException } from '@nestjs/common';
import { PROJECT_ACCESS_KEY } from '../../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../../common/enums/project-permission.enum';
import { DatasourcesController } from '../datasources.controller';
import { DatasourcesService } from '../datasources.service';
import { DatasourceDiagnosticsService } from '../datasource-diagnostics.service';
import { HttpApiClient } from './http-api.client';

describe('POST HTTP API call (designer)', () => {
  const projectId = '10000000-0000-4000-8000-000000000001';
  let service: { findHttpApi: jest.Mock };
  let http: { fetchJson: jest.Mock };
  let controller: DatasourcesController;

  beforeEach(() => {
    service = {
      findHttpApi: jest.fn(),
    };
    http = {
      fetchJson: jest.fn(),
    };
    controller = new DatasourcesController(
      service as unknown as DatasourcesService,
      {} as DatasourceDiagnosticsService,
      http as unknown as HttpApiClient,
    );
  });

  it('uses ProjectPermission.VIEW and returns HTTP 200', () => {
    expect(Reflect.getMetadata(PROJECT_ACCESS_KEY, controller.call)).toEqual({
      permission: ProjectPermission.VIEW,
      resource: 'project',
    });
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, controller.call)).toBe(200);
  });

  it('returns 200 with { success: true, data } when datasource is found and fetch succeeds', async () => {
    const rawData = { items: [1, 2, 3] };
    service.findHttpApi!.mockResolvedValue({
      id: 'ds-1',
      projectId,
      name: 'running_products',
      type: 'HTTP_API',
      config: { url: 'https://factory.local/api' },
    } as any);
    http.fetchJson!.mockResolvedValue({ success: true, json: rawData });

    const result = await controller.call(projectId, { name: 'running_products' });

    expect(service.findHttpApi).toHaveBeenCalledWith(projectId, 'running_products');
    expect(http.fetchJson).toHaveBeenCalledWith({ url: 'https://factory.local/api' });
    expect(result).toEqual({ success: true, data: rawData });
  });

  it('returns 200 with { success: false, message } when fetch fails safely', async () => {
    service.findHttpApi!.mockResolvedValue({
      id: 'ds-1',
      projectId,
      name: 'running_products',
      type: 'HTTP_API',
      config: { url: 'https://factory.local/api' },
    } as any);
    http.fetchJson!.mockResolvedValue({ success: false, message: 'HTTP 500' });

    const result = await controller.call(projectId, { name: 'running_products' });

    expect(result).toEqual({ success: false, message: 'HTTP 500' });
  });

  it('throws NotFoundException when datasource is not found', async () => {
    service.findHttpApi!.mockRejectedValue(
      new NotFoundException('HTTP API "missing" not found'),
    );

    await expect(controller.call(projectId, { name: 'missing' })).rejects.toThrow(
      'HTTP API "missing" not found',
    );
  });
});
