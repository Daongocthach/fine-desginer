import type { DatabaseSync } from 'node:sqlite';

/** Runtime storage is now an empty, project-owned SQLite database.
 * Version 1 belongs to the retired runtime-auth tables: retain them as user data.
 * Version 2 initializes NO tables and also upgrades v1 without deleting/modifying data.
 * Future application data schemas must use explicit, additive migrations.
 */
export function migrateSqlite(db: DatabaseSync): void {
  db.exec('BEGIN IMMEDIATE');
  try {
    const version = Number(
      db.prepare('PRAGMA user_version').get()?.user_version,
    );
    if (version > 2)
      throw new Error('Runtime database is newer than this server');
    if (version < 2) db.exec('PRAGMA user_version = 2');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
