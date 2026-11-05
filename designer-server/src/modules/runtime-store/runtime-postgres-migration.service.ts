import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import type { SQLInputValue } from 'node:sqlite';
import { PrismaService } from '../../database/prisma.service';
import { migrateRuntimeSchema, runtimeSchemaName } from './runtime-schema';
import { sqliteTransaction } from './runtime-sqlite.schema';
import { RuntimeStoreService } from './runtime-store.service';

const TABLES = {
  users: [
    'id',
    'employee_code',
    'password_hash',
    'department',
    'workshop',
    'role_id',
    'status',
    'token_version',
    'created_at',
    'updated_at',
  ],
  refresh_tokens: [
    'id',
    'user_id',
    'family_id',
    'token_hash',
    'expires_at',
    'used_at',
    'created_at',
  ],
  auth_events: [
    'id',
    'user_id',
    'employee_code',
    'action',
    'ip_address',
    'detail',
    'created_at',
  ],
};

/** One-time copy only; PostgreSQL schemas remain preserved with the _migrated suffix. */
@Injectable()
export class RuntimePostgresMigrationService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RuntimePostgresMigrationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly store: RuntimeStoreService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    let projects: Array<{ id: string }>;
    try {
      projects = await this.prisma.project.findMany({ select: { id: true } });
    } catch {
      this.logger.error(
        'Could not enumerate projects for runtime data migration',
      );
      return;
    }
    for (const { id } of projects) {
      try {
        await this.migrateProject(id);
      } catch {
        // SQL errors can contain account hashes or event details: do not log driver error text.
        this.logger.error(
          `Runtime data migration failed for project ${id}; source data preserved`,
        );
      }
    }
  }

  async migrateProject(projectId: string): Promise<void> {
    const release = await this.store.acquire(projectId);
    const dir = this.store.projectDir(projectId);
    const pending = join(dir, '.postgres-migration.pending');
    const source = runtimeSchemaName(projectId);
    try {
      if (this.store.exists(projectId) && !existsSync(pending)) return;
      await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRawUnsafe(
            'SELECT pg_advisory_xact_lock(hashtext($1))',
            source,
          );
          const schemas = await tx.$queryRawUnsafe<
            Array<{ schema_name: string }>
          >(
            'SELECT schema_name FROM information_schema.schemata WHERE schema_name IN ($1, $2)',
            source,
            `${source}_migrated`,
          );
          const original = schemas.some((s) => s.schema_name === source);
          const archived = schemas.some(
            (s) => s.schema_name === `${source}_migrated`,
          );
          // Another server may have completed the copy while this one waited for the PG lock.
          if (this.store.exists(projectId) && !existsSync(pending)) return;
          if (!original && !archived) return;
          if (original && archived)
            throw new Error('Archived runtime schema already exists');
          if (!this.store.exists(projectId)) {
            if (original) await migrateRuntimeSchema(tx, projectId);
            const schema = original ? source : `${source}_migrated`;
            const rows: Record<string, Array<Record<string, unknown>>> = {};
            for (const [table, columns] of Object.entries(TABLES)) {
              rows[table] = await tx.$queryRawUnsafe<
                Array<Record<string, unknown>>
              >(
                `SELECT ${columns.map((c) => `"${c}"`).join(', ')} FROM "${schema}"."${table}"`,
              );
            }
            this.copy(projectId, rows, pending, source);
          }
          if (original) {
            if (archived)
              throw new Error('Archived runtime schema already exists');
            await tx.$executeRawUnsafe(
              `ALTER SCHEMA "${source}" RENAME TO "${source}_migrated"`,
            );
          }
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
          timeout: 120000,
        },
      );
      // Marker survives a failed PG commit: next bootstrap retries rename, never reimports SQLite.
      if (this.store.exists(projectId)) rmSync(pending, { force: true });
    } finally {
      release();
    }
  }

  private copy(
    projectId: string,
    rows: Record<string, Array<Record<string, unknown>>>,
    pending: string,
    source: string,
  ): void {
    const dir = this.store.projectDir(projectId);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const staging = join(dir, `.runtime-import-${randomUUID()}.db`);
    const db = this.store.openFile(staging);
    try {
      sqliteTransaction(db, () => {
        for (const [table, columns] of Object.entries(TABLES)) {
          const statement = db.prepare(
            `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
          );
          for (const row of rows[table])
            statement.run(
              ...columns.map((column) => value(column, row[column])),
            );
        }
      });
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch (error) {
      db.close();
      for (const suffix of ['', '-wal', '-shm'])
        rmSync(staging + suffix, { force: true });
      throw error;
    }
    db.close();
    // Write intent first, then atomically publish only the complete SQLite DB.
    writeFileSync(pending, source, { mode: 0o600 });
    renameSync(staging, this.store.file(projectId));
  }
}

function value(column: string, input: unknown): SQLInputValue {
  if (column === 'detail') return JSON.stringify(input ?? {});
  if (input === null) return null;
  if (column.endsWith('_at'))
    return new Date(input as string | Date).toISOString();
  if (typeof input === 'string' || typeof input === 'number') return input;
  throw new Error('Unsupported legacy runtime value');
}
