import { Prisma } from '@prisma/client';
import { convertLegacyScreen } from '../../hmi-core';
import { persistScreenDocument } from './document-persistence';

const screenId = '50000000-0000-4000-8000-000000000001';
const document = convertLegacyScreen(
  { id: screenId, width: 1280, height: 720 },
  [],
).document;

describe('canonical screen document persistence', () => {
  it('creates the first revision without overwriting a competing first save', async () => {
    const create = jest.fn().mockResolvedValue({});
    const tx = {
      screenDocumentRow: { create },
    } as unknown as Prisma.TransactionClient;
    const next = await persistScreenDocument(
      tx,
      screenId,
      null,
      document,
      'author',
    );
    expect(next.revision).toBe(1);
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        screenId,
        revision: 1,
        updatedById: 'author',
        document: next,
      }),
    });
    create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: '6',
      }),
    );
    await expect(
      persistScreenDocument(tx, screenId, null, document),
    ).rejects.toMatchObject({ response: { code: 'REVISION_CONFLICT' } });
  });

  it('claims the current document revision atomically', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      screenDocumentRow: { updateMany },
    } as unknown as Prisma.TransactionClient;
    const next = await persistScreenDocument(
      tx,
      screenId,
      { revision: 7 },
      document,
    );
    expect(next.revision).toBe(8);
    expect(updateMany).toHaveBeenCalledWith({
      where: { screenId, revision: 7 },
      data: expect.objectContaining({ revision: 8, document: next }),
    });
    updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      persistScreenDocument(tx, screenId, { revision: 7 }, document),
    ).rejects.toMatchObject({ response: { code: 'REVISION_CONFLICT' } });
  });
});
