import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { RuntimeAccessService } from '../runtime/runtime-access.service';
import type { RuntimeViewer } from '../runtime/runtime-viewer.interface';
import type { WriteLimits } from '../runtime/write-limits';
import { RuntimeTagValuesController } from './runtime-tag-values.controller';
import type { TagValuesService } from './tag-values.service';
import type { TagWriteService } from './tag-write.service';

const PROJECT = '00000000-0000-4000-8000-0000000000c1';
const RELEASE = '00000000-0000-4000-8000-0000000000d1';
const TAG = '00000000-0000-4000-8000-0000000000b1';
const OTHER = '00000000-0000-4000-8000-0000000000b2';
const USER = '00000000-0000-4000-8000-0000000000a1';

function setup(
  options: {
    writable?: string[];
    limits?: WriteLimits;
  } = {},
) {
  const writable = options.writable ?? [TAG];
  const values = { read: jest.fn() } as unknown as TagValuesService;
  const write = jest.fn().mockResolvedValue({ tagId: TAG, ok: true });
  const writer = { write } as unknown as TagWriteService;
  const access = {
    assertActiveRelease: jest.fn().mockResolvedValue(undefined),
    tagAccess: jest.fn().mockResolvedValue({
      readableTagIds: new Set(writable),
      writableTagIds: new Set(writable),
      tagScopes: new Map(),
    }),
    writeLimits: jest
      .fn()
      .mockResolvedValue(
        options.limits ?? new Map([[TAG, { min: 0, max: 100 }]]),
      ),
  };
  const controller = new RuntimeTagValuesController(
    values,
    writer,
    access as unknown as RuntimeAccessService,
  );
  return { controller, write, access };
}

function viewer(extra: Partial<RuntimeViewer> = {}): RuntimeViewer {
  return {
    kind: 'runtime',
    projectId: PROJECT,
    mode: 'PROJECT',
    roleId: '00000000-0000-4000-8000-0000000000a2',
    role: null,
    permissions: ['tags.write'],
    canWrite: true,
    userId: USER,
    ...extra,
  } as RuntimeViewer;
}

describe('RuntimeTagValuesController.write', () => {
  it('refuses viewers whose role cannot write', async () => {
    const { controller, write, access } = setup();
    await expect(
      controller.write(viewer({ canWrite: false }), { tagId: TAG, value: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(access.assertActiveRelease).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it('refuses tags no widget of the role writes', async () => {
    const { controller, write } = setup();
    await expect(
      controller.write(viewer(), { tagId: OTHER, value: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(write).not.toHaveBeenCalled();
  });

  it('checks the release of the client before writing', async () => {
    const { controller, access } = setup();
    await controller.write(viewer(), {
      tagId: TAG,
      value: 1,
      releaseId: RELEASE,
    });
    expect(access.assertActiveRelease).toHaveBeenCalledWith(PROJECT, RELEASE);
  });

  it('refuses values outside the limits of the widgets', async () => {
    const { controller, write } = setup();
    await expect(
      controller.write(viewer(), { tagId: TAG, value: 150 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(write).not.toHaveBeenCalled();
  });

  it('writes values within the limits as the runtime consumer', async () => {
    const { controller, write } = setup();
    await expect(
      controller.write(viewer(), {
        tagId: TAG,
        value: 50,
        releaseId: RELEASE,
        consumer: 'designer',
      }),
    ).resolves.toEqual({ tagId: TAG, ok: true });
    expect(write).toHaveBeenCalledWith(
      PROJECT,
      { tagId: TAG, value: 50, consumer: 'runtime' },
      USER,
    );
  });

  it('checks strings and booleans as the numbers the drivers write', async () => {
    const { controller, write } = setup();
    await controller.write(viewer(), { tagId: TAG, value: true });
    await controller.write(viewer(), { tagId: TAG, value: '50' });
    await expect(
      controller.write(viewer(), { tagId: TAG, value: '150' }),
    ).rejects.toThrow(BadRequestException);
    expect(write).toHaveBeenCalledTimes(2);
  });
});
