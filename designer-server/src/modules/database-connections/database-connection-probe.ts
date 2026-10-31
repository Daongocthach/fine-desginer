/** Connection tests, database lists and schema reads of draft and saved connections (DatabaseConnectionsService). */
import { Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DatabaseConnectionTestService } from './database-connection-test.service';
import { DatabaseCredentialsService } from './database-credentials.service';
import {
  resolveConfig,
  savedBaseOf,
  assertSavedPasswordReusable,
} from './database-connection-config.utils';
import {
  DatabaseConnectionTestResponseDto,
  DatabaseListResponseDto,
  DatabaseSchemaResponseDto,
} from './dto/database-connection-response.dto';
import {
  DraftDatabaseConnectionTestDto,
  DraftDatabaseListDto,
  SavedDatabaseListDto,
  CreateDatabaseConnectionDto,
  SavedDatabaseConnectionTestDto,
} from './dto/database-connection.dto';

export class DatabaseConnectionProbe {
  constructor(
    private readonly prisma: PrismaService,
    private readonly credentials: DatabaseCredentialsService,
    private readonly tester: DatabaseConnectionTestService,
    private readonly logger: Logger,
    private readonly assertProject: (projectId: string) => Promise<void>,
  ) {}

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
