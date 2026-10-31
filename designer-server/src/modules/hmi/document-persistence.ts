import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  SCREEN_DOCUMENT_SCHEMA_VERSION,
  type ScreenDocument,
} from '../../hmi-core';

/** Shared document write for both the document API and the widget-list adapter. */
export async function persistScreenDocument(
  tx: Prisma.TransactionClient,
  screenId: string,
  current: { revision: number } | null,
  document: ScreenDocument,
  userId?: string,
) {
  const revision = (current?.revision ?? 0) + 1;
  const next = {
    ...document,
    revision,
    schemaVersion: SCREEN_DOCUMENT_SCHEMA_VERSION,
  };
  const data = {
    document: next as unknown as Prisma.InputJsonValue,
    revision,
    schemaVersion: SCREEN_DOCUMENT_SCHEMA_VERSION,
    updatedById: userId ?? null,
  };
  if (current) {
    const claimed = await tx.screenDocumentRow.updateMany({
      where: { screenId, revision: current.revision },
      data,
    });
    if (claimed.count !== 1)
      throw new ConflictException({
        message: 'The screen was changed by another editor',
        code: 'REVISION_CONFLICT',
        currentRevision: current.revision,
      });
  } else {
    try {
      await tx.screenDocumentRow.create({ data: { screenId, ...data } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException({
          message: 'The screen was changed by another editor',
          code: 'REVISION_CONFLICT',
          currentRevision: 1,
        });
      throw error;
    }
  }
  return next;
}
