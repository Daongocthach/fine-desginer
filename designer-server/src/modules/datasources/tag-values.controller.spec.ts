import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ProjectTagValuesController } from './tag-values.controller';
import type { TagValuesService } from './tag-values.service';
import type { TagWriteService } from './tag-write.service';

const PROJECT = '00000000-0000-4000-8000-0000000000a1';
const TAG = '00000000-0000-4000-8000-0000000000b1';
const user = { id: 'u-engineer' } as AuthUser;

describe('ProjectTagValuesController writes', () => {
  const writer = {
    write: jest.fn(),
    writeMany: jest.fn(),
    writeVariable: jest.fn(),
  };
  const controller = new ProjectTagValuesController(
    {} as TagValuesService,
    writer as unknown as TagWriteService,
  );

  beforeEach(() => jest.clearAllMocks());

  // Runtime writes must go through /runtime/:projectId, where the runtime
  // role and the write limits apply.
  it('always writes as the designer, whatever consumer the client sends', async () => {
    await controller.write(
      PROJECT,
      { tagId: TAG, value: 5_000, consumer: 'runtime' },
      user,
    );
    await controller.writeMany(
      PROJECT,
      {
        consumer: 'runtime',
        writes: [{ tagId: TAG, value: 1, consumer: 'runtime' }],
      },
      user,
    );
    await controller.writeVariable(
      PROJECT,
      { name: 'mode', value: 1, consumer: 'runtime' },
      user,
    );

    expect(writer.write).toHaveBeenCalledWith(
      PROJECT,
      expect.objectContaining({ consumer: 'designer' }),
      user.id,
    );
    expect(writer.writeMany).toHaveBeenCalledWith(
      PROJECT,
      [expect.objectContaining({ tagId: TAG, consumer: 'designer' })],
      user.id,
    );
    expect(writer.writeVariable).toHaveBeenCalledWith(
      PROJECT,
      expect.objectContaining({ consumer: 'designer' }),
      user.id,
    );
  });
});
