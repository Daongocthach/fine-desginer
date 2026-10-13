import { NotFoundException } from '@nestjs/common';
import { RuntimeTagValuesController } from './runtime-tag-values.controller';
import { ProjectTagValuesController } from './tag-values.controller';
import type { TagValuesService } from './tag-values.service';
import type { TagWriteService } from './tag-write.service';
import type { RuntimeAccessService } from '../runtime/runtime-access.service';
import type { RuntimeViewer } from '../runtime/runtime-viewer.interface';

describe('getVar endpoints (read a variable by name)', () => {
  const values = { read: jest.fn() };
  const writer = { variableId: jest.fn() };
  beforeEach(() => {
    jest.resetAllMocks();
    writer.variableId.mockResolvedValue('var-tag');
    values.read.mockResolvedValue({
      values: { 'var-tag': { value: 42, quality: 'Good', timestamp: 't' } },
    });
  });

  it('designer: reads the variable value with the designer connection', async () => {
    const controller = new ProjectTagValuesController(
      values as unknown as TagValuesService,
      writer as unknown as TagWriteService,
    );
    await expect(
      controller.readVariable('project', { name: 'speed' }),
    ).resolves.toEqual({
      name: 'speed',
      tagId: 'var-tag',
      value: 42,
      quality: 'Good',
      timestamp: 't',
    });
    expect(values.read).toHaveBeenCalledWith('project', {
      tagIds: ['var-tag'],
      mode: 'live',
      consumer: 'designer',
    });
  });

  it('runtime: reads with the runtime connection; unknown names are 404', async () => {
    const controller = new RuntimeTagValuesController(
      values as unknown as TagValuesService,
      writer as unknown as TagWriteService,
      {} as RuntimeAccessService,
    );
    const viewer = { projectId: 'project', canWrite: false } as RuntimeViewer;
    values.read.mockResolvedValue({ values: {} });
    await expect(
      controller.readVariable(viewer, { name: 'speed' }),
    ).resolves.toEqual({ name: 'speed', tagId: 'var-tag', value: null });
    expect(values.read).toHaveBeenCalledWith('project', {
      tagIds: ['var-tag'],
      mode: 'live',
      consumer: 'runtime',
    });
    writer.variableId.mockRejectedValue(
      new NotFoundException('Variable not found'),
    );
    await expect(
      controller.readVariable(viewer, { name: 'nope' }),
    ).rejects.toThrow(NotFoundException);
  });
});
