import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import {
  RuntimeLoginRequestDto,
  RuntimeLoginResponseDto,
} from './dto/runtime-login.dto';
import {
  DUMMY_RUNTIME_PASSWORD_HASH,
  verifyRuntimePassword,
} from './runtime-password.utils';
import { RuntimePublicationService } from './runtime-publication.service';

@Injectable()
export class RuntimeLoginService {
  private readonly logger = new Logger(RuntimeLoginService.name);

  constructor(
    private readonly store: RuntimeStoreService,
    private readonly publication: RuntimePublicationService,
    private readonly prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  /** Public runtime login: requires the project to have an active release. */
  async login(
    projectId: string,
    dto: RuntimeLoginRequestDto,
    ip?: string,
  ): Promise<RuntimeLoginResponseDto> {
    await this.publication.assertPublished(projectId);
    return this.verifyCredentials(projectId, dto, ip);
  }

  /** Designer preview login: allows unreleased projects as long as user has access to the project. */
  async previewLogin(
    projectId: string,
    dto: RuntimeLoginRequestDto,
    user: AuthUser,
    ip?: string,
  ): Promise<RuntimeLoginResponseDto> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    return this.verifyCredentials(projectId, dto, ip, user);
  }

  private async verifyCredentials(
    projectId: string,
    dto: RuntimeLoginRequestDto,
    ip?: string,
    authUser?: AuthUser,
  ): Promise<RuntimeLoginResponseDto> {
    const trimmedUsername = dto.username.trim();

    // Constant-time dummy verification when DB file is missing, avoiding file creation.
    if (!this.store.exists(projectId)) {
      this.logger.debug(
        `Runtime login failed: runtime.db does not exist for project ${projectId}`,
      );
      verifyRuntimePassword(dto.password, DUMMY_RUNTIME_PASSWORD_HASH);
      this.recordAudit(projectId, trimmedUsername, false, ip, authUser);
      return { ok: false };
    }

    const release = await this.store.acquire(projectId);
    try {
      if (!this.store.exists(projectId)) {
        verifyRuntimePassword(dto.password, DUMMY_RUNTIME_PASSWORD_HASH);
        this.recordAudit(projectId, trimmedUsername, false, ip, authUser);
        return { ok: false };
      }

      const db = this.store.connection(projectId);

      const tableExists = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'",
        )
        .get();
      if (!tableExists) {
        this.logger.debug(
          `Runtime login failed: table users does not exist in runtime.db for project ${projectId}`,
        );
        verifyRuntimePassword(dto.password, DUMMY_RUNTIME_PASSWORD_HASH);
        this.recordAudit(projectId, trimmedUsername, false, ip, authUser);
        return { ok: false };
      }

      const columns = db
        .prepare('PRAGMA table_info(users)')
        .all()
        .map((col) => String(col.name));
      const hasUsername = columns.includes('username');
      const hasPasswordHash = columns.includes('password_hash');
      if (!hasUsername || !hasPasswordHash) {
        this.logger.debug(
          `Runtime login failed: table users missing required columns for project ${projectId}`,
        );
        verifyRuntimePassword(dto.password, DUMMY_RUNTIME_PASSWORD_HASH);
        this.recordAudit(projectId, trimmedUsername, false, ip, authUser);
        return { ok: false };
      }

      const userRow = db
        .prepare('SELECT * FROM users WHERE username = ?')
        .get(trimmedUsername) as Record<string, unknown> | undefined;

      if (!userRow) {
        this.logger.debug(
          `Runtime login failed: user "${trimmedUsername}" not found in project ${projectId}`,
        );
        verifyRuntimePassword(dto.password, DUMMY_RUNTIME_PASSWORD_HASH);
        this.recordAudit(projectId, trimmedUsername, false, ip, authUser);
        return { ok: false };
      }

      const hasActive = columns.includes('active');
      if (hasActive && Number(userRow.active) === 0) {
        this.logger.debug(
          `Runtime login failed: user "${trimmedUsername}" is inactive (active=0)`,
        );
        verifyRuntimePassword(dto.password, DUMMY_RUNTIME_PASSWORD_HASH);
        this.recordAudit(projectId, trimmedUsername, false, ip, authUser);
        return { ok: false };
      }

      const storedHash =
        typeof userRow.password_hash === 'string' ? userRow.password_hash : '';
      const valid = verifyRuntimePassword(dto.password, storedHash);

      if (!valid) {
        this.logger.debug(
          `Runtime login failed: invalid password for user "${trimmedUsername}"`,
        );
        this.recordAudit(projectId, trimmedUsername, false, ip, authUser);
        return { ok: false };
      }

      this.recordAudit(projectId, trimmedUsername, true, ip, authUser);
      return {
        ok: true,
        user: {
          username: String(userRow.username),
          displayName:
            userRow.display_name != null ? String(userRow.display_name) : null,
          role: userRow.role != null ? String(userRow.role) : null,
        },
      };
    } finally {
      release();
    }
  }

  private recordAudit(
    projectId: string,
    username: string,
    success: boolean,
    ip?: string,
    authUser?: AuthUser,
  ): void {
    this.audit?.log({
      action: 'RUNTIME_LOGIN',
      projectId,
      userId: authUser?.id ?? null,
      actor: authUser?.username ?? username,
      target: 'runtime.db',
      detail: {
        username,
        success,
      },
      ip: ip ?? null,
    });
  }
}
