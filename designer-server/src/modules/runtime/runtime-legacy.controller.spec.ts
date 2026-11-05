import { NotFoundException } from '@nestjs/common';
import { RuntimeLegacyController } from './runtime-legacy.controller';

describe('RuntimeLegacyController', () => {
  const findUnique = jest.fn();
  const controller = new RuntimeLegacyController({
    project: { findUnique },
  } as never);

  it('tells older runtime bundles the runtime is public', async () => {
    findUnique.mockResolvedValueOnce({ id: 'p1', name: 'Plant' });
    await expect(controller.access('p1')).resolves.toEqual({
      projectId: 'p1',
      projectName: 'Plant',
      loginScreenId: null,
      allowRegister: false,
      requireApproval: false,
    });
  });

  it('returns 404 for an unknown project', async () => {
    findUnique.mockResolvedValueOnce(null);
    await expect(controller.access('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('describes an anonymous viewer that may write', () => {
    expect(controller.viewer('p1')).toMatchObject({
      kind: 'anonymous',
      canWrite: true,
    });
  });
});
