import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../../../database/prisma.service';

function nameKey(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase();
}

/**
 * HTTP API names are unique per project because scripts call them by name.
 * `excludeId` is the datasource being updated, so it does not conflict with
 * itself.
 */
export async function assertHttpApiNameFree(
  prisma: Pick<PrismaService, 'datasource'>,
  projectId: string,
  name: string,
  excludeId?: string,
): Promise<void> {
  const others = await prisma.datasource.findMany({
    where: {
      projectId,
      type: 'HTTP_API',
      id: excludeId ? { not: excludeId } : undefined,
    },
    select: { name: true },
  });
  const key = nameKey(name);
  if (others.some((other) => nameKey(other.name) === key))
    throw new ConflictException(`HTTP API "${name}" already exists`);
}
