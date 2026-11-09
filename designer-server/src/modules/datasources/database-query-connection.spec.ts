import type { PrismaService } from '../../database/prisma.service';
import { assertDatabaseQueryConnection } from './database-query-connection';

describe('database query connection validation', () => {
  const findFirst = jest.fn();
  const prisma = {
    projectDatabaseConnection: { findFirst },
  } as unknown as PrismaService;
  it('requires a connection owned by the datasource project', async () => {
    findFirst.mockResolvedValue(null);
    await expect(
      assertDatabaseQueryConnection(prisma, 'project', 'DATABASE_QUERY', {
        connectionId: 'db',
        sql: 'SELECT 1',
      }),
    ).rejects.toThrow('Database connection not found');
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'db', projectId: 'project' },
      select: { id: true, type: true },
    });
  });
  it('checks SQL with the actual saved dialect', async () => {
    findFirst.mockResolvedValue({ id: 'db', type: 'MYSQL' });
    await expect(
      assertDatabaseQueryConnection(prisma, 'project', 'DATABASE_QUERY', {
        connectionId: 'db',
        sql: 'SELECT `update` FROM furnace',
      }),
    ).resolves.toBeUndefined();
    await expect(
      assertDatabaseQueryConnection(prisma, 'project', 'DATABASE_QUERY', {
        connectionId: 'db',
        sql: 'SELECT 1; DELETE FROM furnace',
      }),
    ).rejects.toThrow();
  });
});
