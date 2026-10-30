import { Provider } from '@nestjs/common';
import { DatabaseType } from '../database-connections.constants';
import { DatabaseAdapter } from './database-adapter.interface';
import { assertDatabaseHostAllowed } from './database-host-policy';
import { MySqlAdapter } from './mysql.adapter';
import { PostgresAdapter } from './postgres.adapter';
import { SqlServerAdapter } from './sql-server.adapter';

export const DATABASE_ADAPTERS = 'DATABASE_ADAPTERS';

export const databaseAdaptersProvider: Provider = {
  provide: DATABASE_ADAPTERS,
  useFactory: () => {
    const adapters = new Map<DatabaseType, DatabaseAdapter>();
    const pg = new PostgresAdapter();
    const my = new MySqlAdapter();
    const sql = new SqlServerAdapter();

    for (const adapter of [pg, my, sql])
      adapters.set(adapter.type, withHostPolicy(adapter));

    return adapters;
  },
};

/** Sessions of the adapter check the host (see `database-host-policy.ts`) before connecting. */
function withHostPolicy(adapter: DatabaseAdapter): DatabaseAdapter {
  const createSession = adapter.createSession.bind(adapter);
  adapter.createSession = (config) => {
    const session = createSession(config);
    const connect = session.connect.bind(session);
    session.connect = async () => {
      await assertDatabaseHostAllowed(config.host, config.port);
      return connect();
    };
    return session;
  };
  return adapter;
}
