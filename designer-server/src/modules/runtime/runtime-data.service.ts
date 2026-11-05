import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  chmodSync,
  closeSync,
  openSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { AuditService } from '../audit/audit.service';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import {
  RuntimeBackupDto,
  RuntimeDataInfoDto,
  RuntimeDataQueryDto,
  RuntimeDataRowsDto,
} from './dto/runtime-data.dto';

const SECRET_COLUMN = /(^|_)hash$/i;
export const RUNTIME_BACKUP_NAME = /^runtime-\d{8}-\d{6}\.db$/;
@Injectable()
export class RuntimeDataService {
  constructor(
    private readonly store: RuntimeStoreService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async info(projectId: string): Promise<RuntimeDataInfoDto> {
    const release = await this.store.acquire(projectId);
    try {
      const base: RuntimeDataInfoDto = {
        exists: false,
        fileName: 'runtime.db',
        sizeBytes: 0,
        walSizeBytes: 0,
        schemaVersion: 0,
        createdAt: null,
        tables: [],
        backups: this.backups(projectId),
      };
      if (!this.store.exists(projectId)) return base;
      const db = this.store.connection(projectId);
      const file = statSync(this.store.file(projectId));
      const wal = this.store.file(projectId) + '-wal';
      return {
        ...base,
        exists: true,
        sizeBytes: file.size,
        walSizeBytes: existsSync(wal) ? statSync(wal).size : 0,
        schemaVersion: Number(
          db.prepare('PRAGMA user_version').get()!.user_version,
        ),
        createdAt: file.birthtime.toISOString(),
        tables: db
          .prepare(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB 'sqlite_*' ORDER BY name",
          )
          .all()
          .map(({ name: value }) => {
            const name = String(value);
            return {
              name,
              rowCount: Number(
                db
                  .prepare(
                    `SELECT count(*) AS count FROM ${quoteIdentifier(name)}`,
                  )
                  .get()!.count,
              ),
            };
          }),
      };
    } finally {
      release();
    }
  }

  async rows(
    projectId: string,
    table: string,
    query: RuntimeDataQueryDto,
  ): Promise<RuntimeDataRowsDto> {
    if (
      !Number.isSafeInteger(query.offset) ||
      query.offset < 0 ||
      !Number.isInteger(query.limit) ||
      query.limit < 1 ||
      query.limit > 200
    )
      throw new BadRequestException('Invalid pagination');
    const release = await this.store.acquire(projectId);
    try {
      if (!this.store.exists(projectId))
        throw new NotFoundException('Runtime table not found');
      const db = this.store.connection(projectId);
      const entry = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ? AND name NOT GLOB 'sqlite_*'",
        )
        .get(table);
      if (!entry) throw new NotFoundException('Runtime table not found');
      const name = quoteIdentifier(String(entry.name));
      const columns = db
        .prepare(`SELECT * FROM ${name} LIMIT 0`)
        .columns()
        .map((column) => column.name)
        // Never show secrets kept by older runtime databases (password_hash, token_hash).
        .filter((column) => !SECRET_COLUMN.test(column));
      const order = columns.includes('created_at')
        ? ` ORDER BY "created_at" DESC${columns.includes('id') ? ', "id" DESC' : ''}`
        : '';
      const result = db
        .prepare(`SELECT * FROM ${name}${order} LIMIT ? OFFSET ?`)
        .all(query.limit, query.offset);
      return {
        columns,
        rows: result.map((row) => columns.map((column) => row[column])),
        total: Number(
          db.prepare(`SELECT count(*) AS count FROM ${name}`).get()!.count,
        ),
      };
    } finally {
      release();
    }
  }

  async createBackup(
    projectId: string,
    user: AuthUser,
  ): Promise<RuntimeBackupDto> {
    const entry = await this.store.withDatabase(projectId, (db) => {
      const stamp = new Date()
        .toISOString()
        .replace(/[-:]/g, '')
        .replace('T', '-')
        .slice(0, 15);
      const fileName = `runtime-${stamp}.db`;
      const file = this.backupPath(projectId, fileName);
      if (existsSync(file))
        throw new ConflictException(
          'A backup already exists for this second; try again',
        );
      mkdirSync(join(this.store.projectDir(projectId), 'backups'), {
        recursive: true,
        mode: 0o700,
      });
      try {
        closeSync(openSync(file, 'wx', 0o600));
      } catch (error) {
        if (
          error &&
          typeof error === 'object' &&
          'code' in error &&
          error.code === 'EEXIST'
        )
          throw new ConflictException(
            'A backup already exists for this second; try again',
          );
        throw error;
      }
      try {
        db.prepare('VACUUM INTO ?').run(file);
        chmodSync(file, 0o600);
      } catch (error) {
        if (existsSync(file)) unlinkSync(file);
        throw error;
      }
      const created = this.backupEntry(projectId, fileName);
      for (const old of this.backups(projectId).slice(10))
        unlinkSync(this.backupPath(projectId, old.fileName));
      return created;
    });
    this.log('create', projectId, entry.fileName, user);
    return entry;
  }

  async download(
    projectId: string,
    fileName: string,
    user: AuthUser,
  ): Promise<Buffer> {
    const release = await this.store.acquire(projectId);
    try {
      this.backupEntry(projectId, fileName);
      const data = readFileSync(this.backupPath(projectId, fileName));
      this.log('download', projectId, fileName, user);
      return data;
    } finally {
      release();
    }
  }

  /** Delete the project's runtime database; backups are kept. */
  async deleteDatabase(projectId: string, user: AuthUser): Promise<void> {
    const release = await this.store.acquire(projectId);
    try {
      if (!this.store.exists(projectId))
        throw new NotFoundException('Runtime database not found');
      await this.store.reset(projectId);
      this.audit?.log({
        action: 'runtime_data.database.delete',
        projectId,
        userId: user.id,
        actor: user.username,
        target: 'runtime.db',
      });
    } finally {
      release();
    }
  }

  async deleteBackup(
    projectId: string,
    fileName: string,
    user: AuthUser,
  ): Promise<void> {
    const release = await this.store.acquire(projectId);
    try {
      this.backupEntry(projectId, fileName);
      unlinkSync(this.backupPath(projectId, fileName));
      this.log('delete', projectId, fileName, user);
    } finally {
      release();
    }
  }

  private backupPath(projectId: string, fileName: string): string {
    if (!RUNTIME_BACKUP_NAME.test(fileName))
      throw new BadRequestException('Invalid runtime backup file name');
    return join(this.store.projectDir(projectId), 'backups', fileName);
  }

  private backupEntry(projectId: string, fileName: string): RuntimeBackupDto {
    const file = this.backupPath(projectId, fileName);
    if (!existsSync(file) || !lstatSync(file).isFile())
      throw new NotFoundException('Runtime backup not found');
    const info = statSync(file);
    return {
      fileName,
      sizeBytes: info.size,
      createdAt: info.birthtime.toISOString(),
    };
  }

  private backups(projectId: string): RuntimeBackupDto[] {
    const folder = join(this.store.projectDir(projectId), 'backups');
    if (!existsSync(folder)) return [];
    return readdirSync(folder)
      .filter(
        (name) =>
          RUNTIME_BACKUP_NAME.test(name) &&
          lstatSync(join(folder, name)).isFile(),
      )
      .sort()
      .reverse()
      .map((name) => this.backupEntry(projectId, name));
  }

  private log(
    action: string,
    projectId: string,
    fileName: string,
    user: AuthUser,
  ): void {
    this.audit?.log({
      action: `runtime_data.backup.${action}`,
      projectId,
      userId: user.id,
      actor: user.username,
      target: fileName,
    });
  }
}

function quoteIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}
