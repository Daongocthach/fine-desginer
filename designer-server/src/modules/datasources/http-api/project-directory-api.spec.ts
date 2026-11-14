import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../database/prisma.service';
import type { ProjectDirectoryService } from '../../runtime-store/project-directory.service';
import type { TagWriteService } from '../tag-write.service';
import { HttpApiAuthService } from './http-api-auth.service';
import type { HttpApiClient } from './http-api.client';
import type { HttpApiTokenReader } from './http-api-token-reader.service';

jest.mock('../opc-ua-client.service', () => ({ OpcUaClientService: class {} }));

describe('saved project directory API capability', () => {
  const projectId = '10000000-0000-4000-8000-000000000001';
  const findFirst = jest.fn();
  const call = jest.fn();
  const send = jest.fn();
  const service = new HttpApiAuthService(
    { datasource: { findFirst } } as unknown as PrismaService,
    { send } as unknown as HttpApiClient,
    {} as TagWriteService,
    {} as HttpApiTokenReader,
    { call } as unknown as ProjectDirectoryService,
  );
  beforeEach(() => jest.clearAllMocks());
  it('requires a saved API in the addressed project before accessing SQLite', async () => {
    findFirst.mockResolvedValue(null);
    await expect(
      service.callFunction(projectId, 'Directory_List'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith({
      where: { projectId, type: 'HTTP_API', name: 'Directory_List' },
    });
    expect(call).not.toHaveBeenCalled();
  });
  it('uses the saved operation, never one supplied by the caller, without HTTP requests', async () => {
    findFirst.mockResolvedValue({
      config: { projectDirectoryOperation: 'list' },
    });
    call.mockResolvedValue([{ name: 'X1' }]);
    const result = await service.callFunction(projectId, 'Directory_List', {
      operation: 'createWorkshop',
    });
    expect(call).toHaveBeenCalledWith(projectId, 'list', {
      operation: 'createWorkshop',
    });
    expect(result).toMatchObject({
      success: true,
      status: 200,
      json: [{ name: 'X1' }],
    });
    expect(send).not.toHaveBeenCalled();
  });
});
