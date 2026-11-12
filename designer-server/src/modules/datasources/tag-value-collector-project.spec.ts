import type { PrismaService } from '../../database/prisma.service';
import type { DatasourceDrivers } from './drivers/datasource-drivers';
import type { ReaderState } from './drivers/reader-state';
import type { OpcUaClientService } from './opc-ua-client.service';
import { TagValueCollector } from './tag-value-collector.service';
import { TagValueStore } from './tag-value-store.service';

const projectId = '10000000-0000-4000-8000-000000000001';
const datasourceId = '30000000-0000-4000-8000-000000000001';

/** Starts a reader of `type` and returns the state it was created with. */
async function readerState(type: string): Promise<ReaderState | undefined> {
  let created: ReaderState | undefined;
  const drivers = {
    for: () => ({
      createReader: (state: ReaderState) => {
        created = state;
        return { read: jest.fn(), stop: jest.fn() };
      },
    }),
  };
  const prisma = {
    datasource: { findUnique: jest.fn().mockResolvedValue({ projectId }) },
  };
  const collector = new TagValueCollector(
    prisma as unknown as PrismaService,
    {} as OpcUaClientService,
    new TagValueStore(),
    undefined,
    undefined,
    undefined,
    undefined,
    drivers as unknown as DatasourceDrivers,
  );
  await (
    collector as unknown as {
      reader(id: string, type: string, config: unknown): Promise<unknown>;
    }
  ).reader(datasourceId, type, {});
  return created;
}

describe('TagValueCollector reader project', () => {
  it('gives HTTP_API readers their project, so a bearer token can be read', async () => {
    expect((await readerState('HTTP_API'))?.projectId).toBe(projectId);
  });

  it('keeps the project of DATABASE_QUERY readers', async () => {
    expect((await readerState('DATABASE_QUERY'))?.projectId).toBe(projectId);
  });

  it('does not look the project up for other readers', async () => {
    expect((await readerState('MODBUS_TCP'))?.projectId).toBeUndefined();
  });
});
