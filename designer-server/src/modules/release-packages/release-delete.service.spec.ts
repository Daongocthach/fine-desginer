import { ConflictException, NotFoundException } from '@nestjs/common';
import { ReleaseDeleteService } from './release-delete.service';

jest.mock('node:fs/promises', () => ({ rm: jest.fn().mockResolvedValue(undefined) }));

const PROJECT = '11111111-1111-4111-8111-111111111111';
const RELEASE = '22222222-2222-4222-8222-222222222222';

function setup(opts: {
  release?: { id: string; version: string; status: string } | null;
  activePublicationId?: string | null;
}) {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(0),
    projectPublication: {
      findFirst: jest.fn().mockResolvedValue(opts.release ?? null),
      delete: jest.fn().mockResolvedValue({}),
    },
    project: {
      findUnique: jest.fn().mockResolvedValue({ activePublicationId: opts.activePublicationId ?? null }),
    },
  };
  const prisma = { $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
  const storage = {
    releaseDir: jest.fn(() => '/storage/releases/p/r'),
    sanitize: jest.fn((s: string) => s),
  };
  const audit = { log: jest.fn() };
  const service = new ReleaseDeleteService(prisma as never, storage as never, audit as never);
  return { service, tx, storage, audit };
}

describe('ReleaseDeleteService', () => {
  it('deletes a READY release that is not live and removes its folder', async () => {
    const { service, tx, storage, audit } = setup({
      release: { id: RELEASE, version: '1.0.5', status: 'READY' },
      activePublicationId: 'other',
    });
    const result = await service.remove(PROJECT, RELEASE);
    expect(result).toEqual({ id: RELEASE, version: '1.0.5', deleted: true });
    expect(tx.projectPublication.delete).toHaveBeenCalledWith({ where: { id: RELEASE } });
    expect(storage.releaseDir).toHaveBeenCalledWith(PROJECT, RELEASE);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'release.delete', target: RELEASE }));
  });

  it('refuses to delete the live release', async () => {
    const { service, tx } = setup({
      release: { id: RELEASE, version: '1.0.23', status: 'READY' },
      activePublicationId: RELEASE,
    });
    await expect(service.remove(PROJECT, RELEASE)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.projectPublication.delete).not.toHaveBeenCalled();
  });

  it.each(['QUEUED', 'BUILDING'])('refuses to delete a release that is %s', async (status) => {
    const { service, tx } = setup({
      release: { id: RELEASE, version: '1.0.7', status },
      activePublicationId: null,
    });
    await expect(service.remove(PROJECT, RELEASE)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.projectPublication.delete).not.toHaveBeenCalled();
  });

  it('returns 404 when the release does not belong to the project', async () => {
    const { service, tx } = setup({ release: null });
    await expect(service.remove(PROJECT, RELEASE)).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.projectPublication.delete).not.toHaveBeenCalled();
  });
});
