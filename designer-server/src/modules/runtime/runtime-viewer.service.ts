import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import { Role } from '../../common/enums/role.enum';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import { RuntimeAuthService } from './runtime-auth.service';
import type { RuntimeAuthMode } from './runtime.constants';
import type {
  RuntimeJwtPayload,
  RuntimeViewer,
} from './runtime-viewer.interface';

/** Thrown when the runtime needs a sign-in; the client shows its login page. */
export const RUNTIME_LOGIN_REQUIRED = 'Runtime login required';

const WRITE_RANK: Record<string, number> = { VIEW: 1, EDIT: 2, ADMIN: 3 };

/**
 * Resolves who is viewing a project's runtime from an optional bearer token:
 *
 * - a runtime token of this project (modes PROJECT and PUBLIC);
 * - a designer token of a user with project access (any mode, sees everything,
 *   so engineers can check the runtime without a runtime account);
 * - no token: anonymous, only in mode PUBLIC.
 */
@Injectable()
export class RuntimeViewerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly jwtStrategy: JwtStrategy,
    private readonly runtimeAuth: RuntimeAuthService,
  ) {}

  async resolve(
    projectId: string,
    token: string | undefined,
  ): Promise<RuntimeViewer> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { runtimeAuthMode: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    const mode = project.runtimeAuthMode as RuntimeAuthMode;

    if (!token) {
      if (mode === 'PUBLIC') return anonymousViewer(projectId);
      throw new UnauthorizedException(RUNTIME_LOGIN_REQUIRED);
    }

    const runtimePayload = await this.runtimeAuth.verifyAccessToken(token);
    if (runtimePayload) {
      const viewer = await this.fromRuntimePayload(
        projectId,
        mode,
        runtimePayload,
      );
      if (!viewer) throw new UnauthorizedException(RUNTIME_LOGIN_REQUIRED);
      return viewer;
    }

    const designer = await this.designerUser(token);
    if (!designer) throw new UnauthorizedException(RUNTIME_LOGIN_REQUIRED);
    const viewer = await this.fromDesignerUser(projectId, mode, designer);
    if (!viewer) throw new UnauthorizedException(RUNTIME_LOGIN_REQUIRED);
    return viewer;
  }

  /** Viewer of a runtime session; undefined when the session is invalid for this project. */
  async fromRuntimePayload(
    projectId: string,
    mode: RuntimeAuthMode | undefined,
    payload: RuntimeJwtPayload,
  ): Promise<RuntimeViewer | undefined> {
    if (payload.pid !== projectId) return undefined;
    const currentMode =
      mode ??
      ((
        await this.prisma.project.findUnique({
          where: { id: projectId },
          select: { runtimeAuthMode: true },
        })
      )?.runtimeAuthMode as RuntimeAuthMode | undefined);
    // Switching the project back to designer accounts ends runtime sessions.
    if (!currentMode || currentMode === 'DESIGNER') return undefined;
    const user = await this.runtimeAuth.sessionUser(payload);
    if (!user) return undefined;
    return {
      kind: 'runtime',
      projectId,
      mode: currentMode,
      unrestricted: false,
      roleId: user.role.id,
      canWrite: user.role.canWrite,
      userId: user.id,
    };
  }

  /** Viewer of a designer account; undefined without project access. */
  async fromDesignerUser(
    projectId: string,
    mode: RuntimeAuthMode,
    user: AuthUser,
  ): Promise<RuntimeViewer | undefined> {
    let permission: string | undefined;
    if (user.role === Role.ADMIN) permission = ProjectPermission.ADMIN;
    else {
      const membership = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: user.id } },
        select: { permission: true },
      });
      if (!membership) return undefined;
      // OPERATOR accounts are read-only (same rule as ProjectAccessGuard).
      permission =
        user.role === Role.OPERATOR
          ? ProjectPermission.VIEW
          : membership.permission;
    }
    return {
      kind: 'designer',
      projectId,
      mode,
      unrestricted: true,
      roleId: null,
      canWrite: (WRITE_RANK[permission] ?? 0) >= WRITE_RANK.EDIT,
      userId: user.id,
    };
  }

  private async designerUser(token: string): Promise<AuthUser | undefined> {
    try {
      const payload = await this.jwt.verifyAsync<{
        sub: string;
        username: string;
        role: string;
        sid: string;
      }>(token, {
        secret: this.config.getOrThrow<string>('JWT_SECRET'),
        issuer: 'fine-designer-server',
        audience: 'fine-designer-api',
      });
      return (await this.jwtStrategy.validate(payload)) as AuthUser;
    } catch {
      return undefined;
    }
  }
}

function anonymousViewer(projectId: string): RuntimeViewer {
  return {
    kind: 'anonymous',
    projectId,
    mode: 'PUBLIC',
    unrestricted: false,
    roleId: null,
    canWrite: false,
  };
}
