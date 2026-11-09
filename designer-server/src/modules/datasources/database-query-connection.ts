import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import type { DatabaseType } from '../database-connections/database-connections.constants';
import {
  checkReadOnlySql,
  SQL_GUARD_MESSAGES,
} from '../database-connections/query/sql-guard';

/** The driver validates structure; ownership and dialect require the saved row. */
export async function assertDatabaseQueryConnection(
  prisma: PrismaService,
  projectId: string,
  type: string,
  config: unknown,
): Promise<void> {
  if (type !== 'DATABASE_QUERY') return;
  const { connectionId, sql } = config as { connectionId: string; sql: string };
  const connection = await prisma.projectDatabaseConnection.findFirst({
    where: { id: connectionId, projectId },
    select: { id: true, type: true },
  });
  if (!connection)
    throw new BadRequestException('Database connection not found');
  const checked = checkReadOnlySql(sql, connection.type as DatabaseType);
  if (!checked.ok)
    throw new BadRequestException(SQL_GUARD_MESSAGES[checked.reason]);
}
