import type { DatabaseSync } from 'node:sqlite';

/** Append migrations; never change a version already deployed. */
export const SQLITE_MIGRATIONS = [
  {
    version: 1,
    sql: `
    CREATE TABLE users (
      id TEXT PRIMARY KEY NOT NULL,
      employee_code TEXT NOT NULL CHECK(length(employee_code) <= 50),
      password_hash TEXT NOT NULL,
      department TEXT CHECK(length(department) <= 150),
      workshop TEXT CHECK(length(workshop) <= 150),
      role_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('PENDING','ACTIVE','LOCKED')),
      token_version INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE UNIQUE INDEX users_employee_code_key ON users(employee_code);
    CREATE INDEX users_role_id_idx ON users(role_id);
    CREATE TABLE refresh_tokens (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      family_id TEXT NOT NULL,
      token_hash TEXT NOT NULL CHECK(length(token_hash) <= 64),
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE UNIQUE INDEX refresh_tokens_token_hash_key ON refresh_tokens(token_hash);
    CREATE INDEX refresh_tokens_user_id_idx ON refresh_tokens(user_id);
    CREATE INDEX refresh_tokens_family_id_idx ON refresh_tokens(family_id);
    CREATE TABLE auth_events (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      employee_code TEXT CHECK(length(employee_code) <= 50),
      action TEXT NOT NULL CHECK(length(action) <= 40),
      ip_address TEXT CHECK(length(ip_address) <= 100),
      detail TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(detail)),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX auth_events_user_created_idx ON auth_events(user_id,created_at DESC);
    CREATE INDEX auth_events_code_action_created_idx ON auth_events(employee_code,action,created_at);
  `,
  },
] as const;

export function sqliteTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function migrateSqlite(db: DatabaseSync): void {
  const current = Number(db.prepare('PRAGMA user_version').get()?.user_version);
  if (current > SQLITE_MIGRATIONS.at(-1)!.version)
    throw new Error('Runtime database is newer than this server');
  for (const migration of SQLITE_MIGRATIONS) {
    if (migration.version <= current) continue;
    sqliteTransaction(db, () => {
      // Another process may have migrated while this connection waited for the write lock.
      const latest = Number(
        db.prepare('PRAGMA user_version').get()?.user_version,
      );
      if (latest > SQLITE_MIGRATIONS.at(-1)!.version)
        throw new Error('Runtime database is newer than this server');
      if (latest >= migration.version) return;
      db.exec(migration.sql);
      db.exec(`PRAGMA user_version = ${migration.version}`);
    });
  }
}
