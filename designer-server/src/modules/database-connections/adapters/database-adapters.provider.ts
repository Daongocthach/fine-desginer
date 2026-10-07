import { Provider } from '@nestjs/common';
import { DatabaseType } from '../database-connections.constants';
import { DatabaseAdapter } from './database-adapter.interface';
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

    adapters.set(pg.type, pg);
    adapters.set(my.type, my);
    adapters.set(sql.type, sql);

    return adapters;
  },
};
