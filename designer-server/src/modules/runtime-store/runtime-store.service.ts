import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { chmodSync, existsSync, mkdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { serverPath } from '../release-packages/release-storage';
import { migrateSqlite } from './runtime-sqlite.schema';

/** Lazy per-project SQLite connections and locks, shared by runtime data and backups. */
@Injectable()
export class RuntimeStoreService implements OnApplicationShutdown {
  readonly root: string;
  private readonly logger = new Logger(RuntimeStoreService.name);
  private readonly deleted = new Set<string>();
  private readonly connections = new Map<string, DatabaseSync>();
  private readonly queues = new Map<string, Promise<void>>();

  constructor(config: ConfigService) {
    this.root = serverPath(
      config.get<string>('RUNTIME_DATA_DIR', 'storage/runtime'),
    );
  }

  projectDir(projectId: string): string {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        projectId,
      )
    )
      throw new Error('Invalid project id');
    return join(this.root, projectId.toLowerCase());
  }

  file(projectId: string): string {
    return join(this.projectDir(projectId), 'runtime.db');
  }

  exists(projectId: string): boolean {
    return existsSync(this.file(projectId));
  }

  /** Hold this lock across async work to serialize database access and backup operations. */
  async acquire(projectId: string): Promise<() => void> {
    const key = this.projectDir(projectId);
    const previous = this.queues.get(key) ?? Promise.resolve();
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => held);
    this.queues.set(key, tail);
    await previous;
    return () => {
      release();
      if (this.queues.get(key) === tail) this.queues.delete(key);
    };
  }

  openFile(file: string): DatabaseSync {
    const fresh = !existsSync(file);
    const db = new DatabaseSync(file);
    try {
      if (fresh) chmodSync(file, 0o600);
      db.exec(
        'PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON;',
      );
      migrateSqlite(db);
      return db;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  /** Internal: caller must hold the project's lock. */
  connection(projectId: string): DatabaseSync {
    const key = this.file(projectId);
    if (this.deleted.has(key))
      throw new Error('Runtime project has been deleted');
    let db = this.connections.get(key);
    if (!db) {
      mkdirSync(this.projectDir(projectId), { recursive: true, mode: 0o700 });
      db = this.openFile(key);
      this.connections.set(key, db);
    }
    return db;
  }

  async withDatabase<T>(
    projectId: string,
    fn: (db: DatabaseSync) => T,
  ): Promise<T> {
    const release = await this.acquire(projectId);
    try {
      return fn(this.connection(projectId));
    } finally {
      release();
    }
  }

  private close(projectId: string): void {
    const file = this.file(projectId);
    this.connections.get(file)?.close();
    this.connections.delete(file);
  }

  /** Delete runtime.db (and its WAL files); backups stay. The next use creates it empty. Caller must hold the lock. */
  async reset(projectId: string): Promise<void> {
    this.close(projectId);
    const file = this.file(projectId);
    await Promise.all(
      ['', '-wal', '-shm'].map((suffix) => rm(file + suffix, { force: true })),
    );
  }

  /** Called only after the designer DB commits project deletion. Cleanup is best-effort. */
  async drop(projectId: string): Promise<void> {
    const release = await this.acquire(projectId);
    try {
      this.deleted.add(this.file(projectId));
      this.close(projectId);
      await rm(this.projectDir(projectId), { recursive: true, force: true });
    } catch {
      this.logger.error(
        `Could not remove runtime data for project ${projectId}`,
      );
    } finally {
      release();
    }
  }

  async onApplicationShutdown(): Promise<void> {
    for (const file of [...this.connections.keys()]) {
      const projectId = file.split(/[\\/]/).at(-2)!;
      const release = await this.acquire(projectId);
      try {
        this.close(projectId);
      } finally {
        release();
      }
    }
  }
}
