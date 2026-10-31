import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import {
  CONNECTION_NAME_MAX_LENGTH,
  DatabaseTestErrorCode,
  PUBLIC_CONNECTION_SELECT,
} from './database-connections.constants';
import {
  assertSavedPasswordReusable,
  normalizeTls,
  resolveConfig,
  savedBaseOf,
} from './database-connection-config.utils';
import { DatabaseConnectionTestService } from './database-connection-test.service';
import { DatabaseCredentialsService } from './database-credentials.service';
import {
  CreateDatabaseConnectionDto,
  DatabaseConnectionListQueryDto,
  DraftDatabaseConnectionTestDto,
  DraftDatabaseListDto,
  SavedDatabaseConnectionTestDto,
  SavedDatabaseListDto,
  UpdateDatabaseConnectionDto,
} from './dto/database-connection.dto';
import {
  DatabaseConnectionListResponseDto,
  DatabaseConnectionResponseDto,
  DatabaseConnectionTestResponseDto,
  DatabaseListResponseDto,
  DatabaseSchemaResponseDto,
} from './dto/database-connection-response.dto';

function nameKeyOf(name: string): string {
  const normalized = name.normalize('NFKC').trim().toLowerCase();
  if (normalized.length > CONNECTION_NAME_MAX_LENGTH) {
    throw new BadRequestException('name is too long after normalization');
  }
  return normalized;
}

function toResponse(row: {
  id: string;
  projectId: string;
  name: string;
  type: string;
  host: string;
  port: number;
  databaseName: string;
  username: string;
  tlsEnabled: boolean;
  tlsVerifyCertificate: boolean;
  connectTimeoutMs: number;
  lastTestStatus: string | null;
  lastTestedAt: Date | null;
  lastTestDurationMs: number | null;
  lastTestErrorCode: string | null;
  createdAt: Date;
  updatedAt: Date;
}): DatabaseConnectionResponseDto {
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    type: row.type as DatabaseConnectionResponseDto['type'],
    host: row.host,
    port: row.port,
    databaseName: row.databaseName,
    username: row.username,
    tlsEnabled: row.tlsEnabled,
    tlsVerifyCertificate: row.tlsVerifyCertificate,
    connectTimeoutMs: row.connectTimeoutMs,
    hasPassword: true,
    lastTestStatus: (row.lastTestStatus as 'SUCCESS' | 'FAILED' | null) ?? null,
    lastTestedAt: row.lastTestedAt ? row.lastTestedAt.toISOString() : null,
    lastTestDurationMs: row.lastTestDurationMs,
    lastTestErrorCode:
      (row.lastTestErrorCode as DatabaseTestErrorCode | null) ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class DatabaseConnectionsService {
  private readonly logger = new Logger(DatabaseConnectionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly credentials: DatabaseCredentialsService,
    private readonly tester: DatabaseConnectionTestService,
  ) {}

  private async assertProject(projectId: string): Promise<void> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) {
      throw new NotFoundException({
        message: 'Project not found',
        code: 'PROJECT_NOT_FOUND',
      });
    }
  }

  async list(
    projectId: string,
    query: DatabaseConnectionListQueryDto,
  ): Promise<DatabaseConnectionListResponseDto> {
    await this.assertProject(projectId);

    const where: {
      projectId: string;
      OR?: Array<{
        name?: { contains: string; mode: 'insensitive' };
        host?: { contains: string; mode: 'insensitive' };
        databaseName?: { contains: string; mode: 'insensitive' };
      }>;
    } = {
      projectId,
    };

    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { host: { contains: query.q, mode: 'insensitive' } },
        { databaseName: { contains: query.q, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.projectDatabaseConnection.findMany({
        where,
        select: PUBLIC_CONNECTION_SELECT,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: query.offset,
        take: query.limit,
      }),
      this.prisma.projectDatabaseConnection.count({ where }),
    ]);

    return {
      items: items.map(toResponse),
      total,
      offset: query.offset,
      limit: query.limit,
    };
  }

  async findOne(
    projectId: string,
    connectionId: string,
  ): Promise<DatabaseConnectionResponseDto> {
    const row = await this.prisma.projectDatabaseConnection.findFirst({
      where: { id: connectionId, projectId },
      select: PUBLIC_CONNECTION_SELECT,
    });

    if (!row) {
      throw new NotFoundException({
        message: 'Database connection not found',
        code: 'DATABASE_CONNECTION_NOT_FOUND',
      });
    }

    return toResponse(row);
  }

  async create(
    projectId: string,
    dto: CreateDatabaseConnectionDto,
  ): Promise<DatabaseConnectionResponseDto> {
    await this.assertProject(projectId);
    this.credentials.assertAvailable();

    const id = randomUUID();
    const nameKey = nameKeyOf(dto.name);
    const encryptedPassword = this.credentials.encrypt(dto.password, {
      projectId,
      connectionId: id,
    });
    const config = resolveConfig(dto, dto.password);

    try {
      const created = await this.prisma.projectDatabaseConnection.create({
        data: {
          id,
          projectId,
          name: dto.name,
          nameKey,
          type: config.type,
          host: config.host,
          port: config.port,
          databaseName: config.databaseName,
          username: config.username,
          encryptedPassword,
          encryptionVersion: 1,
          tlsEnabled: config.tlsEnabled,
          tlsVerifyCertificate: config.tlsVerifyCertificate,
          connectTimeoutMs: config.connectTimeoutMs,
          configVersion: 1,
        },
        select: PUBLIC_CONNECTION_SELECT,
      });

      return toResponse(created);
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: string }).code === 'P2002'
      ) {
        throw new ConflictException({
          message: 'A connection with this name already exists in the project',
          code: 'DATABASE_CONNECTION_NAME_TAKEN',
        });
      }
      throw error;
    }
  }

  async update(
    projectId: string,
    connectionId: string,
    dto: UpdateDatabaseConnectionDto,
  ): Promise<DatabaseConnectionResponseDto> {
    const current = await this.prisma.projectDatabaseConnection.findFirst({
      where: { id: connectionId, projectId },
      select: {
        id: true,
        type: true,
        host: true,
        port: true,
        databaseName: true,
        username: true,
        tlsEnabled: true,
        tlsVerifyCertificate: true,
        connectTimeoutMs: true,
      },
    });

    if (!current) {
      throw new NotFoundException({
        message: 'Database connection not found',
        code: 'DATABASE_CONNECTION_NOT_FOUND',
      });
    }

    const mergedTls = normalizeTls({
      tlsEnabled: dto.tlsEnabled ?? current.tlsEnabled,
      tlsVerifyCertificate:
        dto.tlsVerifyCertificate ?? current.tlsVerifyCertificate,
    });

    const next = {
      type: dto.type ?? (current.type as CreateDatabaseConnectionDto['type']),
      host: dto.host ?? current.host,
      port: dto.port ?? current.port,
      databaseName: dto.databaseName ?? current.databaseName,
      username: dto.username ?? current.username,
      tlsEnabled: mergedTls.tlsEnabled,
      tlsVerifyCertificate: mergedTls.tlsVerifyCertificate,
      connectTimeoutMs: dto.connectTimeoutMs ?? current.connectTimeoutMs,
    };

    const connectionFieldsChanged =
      next.type !== current.type ||
      next.host !== current.host ||
      next.port !== current.port ||
      next.databaseName !== current.databaseName ||
      next.username !== current.username ||
      next.tlsEnabled !== current.tlsEnabled ||
      next.tlsVerifyCertificate !== current.tlsVerifyCertificate ||
      next.connectTimeoutMs !== current.connectTimeoutMs;

    const passwordProvided = dto.password !== undefined;
    if (!passwordProvided) assertSavedPasswordReusable(current, next);
    const connectionChanged = connectionFieldsChanged || passwordProvided;

    const data: Record<string, unknown> = {};

    if (dto.name !== undefined) {
      data.name = dto.name;
      data.nameKey = nameKeyOf(dto.name);
    }
    if (dto.type !== undefined) data.type = next.type;
    if (dto.host !== undefined) data.host = next.host;
    if (dto.port !== undefined) data.port = next.port;
    if (dto.databaseName !== undefined) data.databaseName = next.databaseName;
    if (dto.username !== undefined) data.username = next.username;
    if (
      dto.tlsEnabled !== undefined ||
      dto.tlsVerifyCertificate !== undefined
    ) {
      data.tlsEnabled = next.tlsEnabled;
      data.tlsVerifyCertificate = next.tlsVerifyCertificate;
    }
    if (dto.connectTimeoutMs !== undefined)
      data.connectTimeoutMs = next.connectTimeoutMs;

    if (passwordProvided) {
      this.credentials.assertAvailable();
      data.encryptedPassword = this.credentials.encrypt(dto.password!, {
        projectId,
        connectionId,
      });
    }

    if (connectionChanged) {
      data.configVersion = { increment: 1 };
      data.lastTestStatus = null;
      data.lastTestedAt = null;
      data.lastTestDurationMs = null;
      data.lastTestErrorCode = null;
    }

    try {
      const updated = await this.prisma.projectDatabaseConnection.update({
        where: { id: connectionId, projectId },
        data,
        select: PUBLIC_CONNECTION_SELECT,
      });
      return toResponse(updated);
    } catch (error: unknown) {
      const err = error as { code?: string };
      if (err.code === 'P2002') {
        throw new ConflictException({
          message: 'A connection with this name already exists in the project',
          code: 'DATABASE_CONNECTION_NAME_TAKEN',
        });
      }
      if (err.code === 'P2025') {
        throw new NotFoundException({
          message: 'Database connection not found',
          code: 'DATABASE_CONNECTION_NOT_FOUND',
        });
      }
      throw error;
    }
  }

  async remove(
    projectId: string,
    connectionId: string,
  ): Promise<{ id: string }> {
    const deleted = await this.prisma.projectDatabaseConnection.deleteMany({
      where: { id: connectionId, projectId },
    });

    if (deleted.count === 0) {
      throw new NotFoundException({
        message: 'Database connection not found',
        code: 'DATABASE_CONNECTION_NOT_FOUND',
      });
    }

    return { id: connectionId };
  }

  async testDraft(
    projectId: string,
    dto: DraftDatabaseConnectionTestDto,
    userId?: string,
  ): Promise<DatabaseConnectionTestResponseDto> {
    await this.assertProject(projectId);
    this.credentials.assertAvailable();

    const config = resolveConfig(dto, dto.password);
    return this.tester.run({
      projectId,
      userId,
      mode: 'draft',
      config,
    });
  }

  /** Lists the databases of a draft server configuration (connection form). */
  async listDraftDatabases(
    projectId: string,
    dto: DraftDatabaseListDto,
    userId?: string,
  ): Promise<DatabaseListResponseDto> {
    await this.assertProject(projectId);
    this.credentials.assertAvailable();

    const config = resolveConfig(
      { ...dto, databaseName: dto.databaseName ?? '' },
      dto.password,
    );
    return this.tester.listDatabases({
      projectId,
      userId,
      mode: 'draft',
      config,
    });
  }

  /**
   * Lists the databases while editing a saved connection; the saved password
   * is used when none is given. Nothing is recorded on the connection.
   */
  async listSavedDatabases(
    projectId: string,
    connectionId: string,
    dto: SavedDatabaseListDto,
    userId?: string,
  ): Promise<DatabaseListResponseDto> {
    this.credentials.assertAvailable();

    const row = await this.prisma.projectDatabaseConnection.findFirst({
      where: { id: connectionId, projectId },
      select: {
        type: true,
        host: true,
        port: true,
        username: true,
        tlsEnabled: true,
        tlsVerifyCertificate: true,
        connectTimeoutMs: true,
        encryptedPassword: true,
        encryptionVersion: true,
      },
    });
    if (!row) {
      throw new NotFoundException({
        message: 'Database connection not found',
        code: 'DATABASE_CONNECTION_NOT_FOUND',
      });
    }

    const config = resolveConfig(
      { ...dto, databaseName: dto.databaseName ?? '' },
      dto.password ?? '',
      savedBaseOf(row),
    );
    if (dto.password === undefined) {
      assertSavedPasswordReusable(row, config);
      config.password = this.credentials.decrypt(
        {
          encryptedPassword: row.encryptedPassword,
          encryptionVersion: row.encryptionVersion,
        },
        { projectId, connectionId },
      );
    }
    return this.tester.listDatabases({
      projectId,
      connectionId,
      userId,
      mode: 'saved',
      config,
    });
  }

  /** Tables, views and columns of a saved connection's database (designer browsing). */
  async readSchema(
    projectId: string,
    connectionId: string,
    userId?: string,
  ): Promise<DatabaseSchemaResponseDto> {
    this.credentials.assertAvailable();

    const row = await this.prisma.projectDatabaseConnection.findFirst({
      where: { id: connectionId, projectId },
      select: {
        type: true,
        host: true,
        port: true,
        databaseName: true,
        username: true,
        tlsEnabled: true,
        tlsVerifyCertificate: true,
        connectTimeoutMs: true,
        encryptedPassword: true,
        encryptionVersion: true,
      },
    });
    if (!row) {
      throw new NotFoundException({
        message: 'Database connection not found',
        code: 'DATABASE_CONNECTION_NOT_FOUND',
      });
    }

    const password = this.credentials.decrypt(
      {
        encryptedPassword: row.encryptedPassword,
        encryptionVersion: row.encryptionVersion,
      },
      { projectId, connectionId },
    );
    const config = resolveConfig(
      {
        type: row.type as CreateDatabaseConnectionDto['type'],
        host: row.host,
        port: row.port,
        databaseName: row.databaseName,
        username: row.username,
        tlsEnabled: row.tlsEnabled,
        tlsVerifyCertificate: row.tlsVerifyCertificate,
        connectTimeoutMs: row.connectTimeoutMs,
      },
      password,
    );
    return this.tester.readSchema({ projectId, connectionId, userId, config });
  }

  async testSaved(
    projectId: string,
    connectionId: string,
    dto: SavedDatabaseConnectionTestDto,
    userId?: string,
  ): Promise<DatabaseConnectionTestResponseDto> {
    this.credentials.assertAvailable();

    const row = await this.prisma.projectDatabaseConnection.findFirst({
      where: { id: connectionId, projectId },
      select: {
        id: true,
        type: true,
        host: true,
        port: true,
        databaseName: true,
        username: true,
        tlsEnabled: true,
        tlsVerifyCertificate: true,
        connectTimeoutMs: true,
        encryptedPassword: true,
        encryptionVersion: true,
        configVersion: true,
      },
    });

    if (!row) {
      throw new NotFoundException({
        message: 'Database connection not found',
        code: 'DATABASE_CONNECTION_NOT_FOUND',
      });
    }

    if (dto.override) {
      const config = resolveConfig(
        dto.override,
        dto.override.password ?? '',
        savedBaseOf({
          tlsEnabled: row.tlsEnabled,
          tlsVerifyCertificate: row.tlsVerifyCertificate,
          connectTimeoutMs: row.connectTimeoutMs,
        }),
      );
      if (dto.override.password === undefined) {
        assertSavedPasswordReusable(row, config);
        config.password = this.credentials.decrypt(
          {
            encryptedPassword: row.encryptedPassword,
            encryptionVersion: row.encryptionVersion,
          },
          { projectId, connectionId },
        );
      }

      return this.tester.run({
        projectId,
        connectionId,
        userId,
        mode: 'override',
        config,
      });
    }

    // Saved test without override
    const password = this.credentials.decrypt(
      {
        encryptedPassword: row.encryptedPassword,
        encryptionVersion: row.encryptionVersion,
      },
      { projectId, connectionId },
    );

    const config = resolveConfig(
      {
        type: row.type as CreateDatabaseConnectionDto['type'],
        host: row.host,
        port: row.port,
        databaseName: row.databaseName,
        username: row.username,
        tlsEnabled: row.tlsEnabled,
        tlsVerifyCertificate: row.tlsVerifyCertificate,
        connectTimeoutMs: row.connectTimeoutMs,
      },
      password,
    );

    const result = await this.tester.run({
      projectId,
      connectionId,
      userId,
      mode: 'saved',
      config,
    });

    try {
      const updated = await this.prisma.projectDatabaseConnection.updateMany({
        where: {
          id: connectionId,
          projectId,
          configVersion: row.configVersion,
        },
        data: {
          lastTestStatus: result.success ? 'SUCCESS' : 'FAILED',
          lastTestedAt: new Date(result.testedAt),
          lastTestDurationMs: result.durationMs,
          lastTestErrorCode: result.errorCode ?? null,
        },
      });

      if (updated.count === 0) {
        this.logger.debug(
          `Skipped updating test result for connection ${connectionId} as configVersion changed or deleted`,
        );
      }
    } catch (error) {
      this.logger.error('Failed to update saved connection test result', error);
      throw error;
    }

    return result;
  }
}
