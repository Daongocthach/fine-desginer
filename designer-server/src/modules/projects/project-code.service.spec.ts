import { ConflictException, NotFoundException } from '@nestjs/common';
import { validate } from 'class-validator';
import { PrismaService } from '../../database/prisma.service';
import { ProjectCodeService } from './project-code.service';
import { CreateProjectCodeDto } from './dto/project-code.dto';

describe('ProjectCodeService', () => {
  const asset = {
    id: 'asset',
    projectId: 'project',
    kind: 'HTML',
    name: 'card',
    source: '<p>Card</p>',
    revision: 1,
  };
  const code = {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
    deleteMany: jest.fn(),
  };
  const widget = { findMany: jest.fn() };
  const service = new ProjectCodeService({
    projectCodeAsset: code,
    widget,
  } as unknown as PrismaService);
  beforeEach(() => {
    jest.resetAllMocks();
    code.findMany.mockResolvedValue([asset]);
    widget.findMany.mockResolvedValue([]);
  });
  it('lists actual widget usages in a project', async () => {
    widget.findMany.mockResolvedValue([
      {
        id: 'w',
        name: 'Widget',
        screenId: 's',
        screen: { name: 'Main' },
        config: { htmlAssetId: asset.id },
      },
    ]);
    const result = await service.list('project');
    expect(result[0].usages).toEqual([
      {
        widgetId: 'w',
        widgetName: 'Widget',
        screenId: 's',
        screenName: 'Main',
      },
    ]);
    expect(code.findMany).toHaveBeenCalledWith({
      where: { projectId: 'project' },
      orderBy: { name: 'asc' },
    });
  });
  it('creates persistent code with a trimmed name', async () => {
    await service.create('project', {
      kind: 'HTML',
      name: ' card ',
      source: '<p>Card</p>',
    });
    expect(code.create).toHaveBeenCalledWith({
      data: {
        projectId: 'project',
        kind: 'HTML',
        name: 'card',
        source: '<p>Card</p>',
      },
    });
  });
  it('rejects updating code from another project', async () => {
    code.findFirst.mockResolvedValue(null);
    await expect(service.update('other', asset.id, asset)).rejects.toThrow(
      NotFoundException,
    );
    expect(code.updateMany).not.toHaveBeenCalled();
  });
  it('rejects stale edits', async () => {
    code.findFirst.mockResolvedValue(asset);
    code.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.update('project', asset.id, asset)).rejects.toThrow(
      ConflictException,
    );
  });
  it('updates by revision and keeps identity', async () => {
    code.findFirst.mockResolvedValue(asset);
    code.updateMany.mockResolvedValue({ count: 1 });
    code.findUniqueOrThrow.mockResolvedValue({ ...asset, revision: 2 });
    expect(await service.update('project', asset.id, asset)).toMatchObject({
      id: asset.id,
      revision: 2,
    });
    expect(code.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: asset.id, projectId: 'project', revision: 1 },
      }),
    );
  });
  it('blocks deletion of referenced code', async () => {
    widget.findMany.mockResolvedValue([
      {
        id: 'w',
        name: 'Widget',
        screenId: 's',
        screen: { name: 'Main' },
        config: { htmlAssetId: asset.id },
      },
    ]);
    await expect(service.remove('project', asset.id)).rejects.toThrow(
      ConflictException,
    );
    expect(code.deleteMany).not.toHaveBeenCalled();
  });
  it('deletes unused code within the project', async () => {
    await service.remove('project', asset.id);
    expect(code.deleteMany).toHaveBeenCalledWith({
      where: { id: asset.id, projectId: 'project' },
    });
  });
  it('validates kind, whitespace names, source size', async () => {
    const dto = Object.assign(new CreateProjectCodeDto(), {
      kind: 'PYTHON',
      name: '   ',
      source: 'x'.repeat(100001),
    });
    expect((await validate(dto)).map((error) => error.property)).toEqual(
      expect.arrayContaining(['kind', 'name', 'source']),
    );
  });
});
