import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RuntimeAuthService } from './runtime-auth.service';
import {
  RuntimePolicyService,
  type RuntimeAccessPolicy,
} from './runtime-policy';
import type {
  RuntimeJwtPayload,
  RuntimeViewer,
} from './runtime-viewer.interface';

/** Thrown when the runtime needs a sign-in; the client shows its login page. */
export const RUNTIME_LOGIN_REQUIRED = 'Runtime login required';

/**
 * Resolves who is viewing a project's runtime from an optional bearer token:
 *
 * - a runtime access token of this project: the account and its role, with
 *   the permissions published with the active release;
 * - no token: anonymous, only in mode PUBLIC.
 *
 * Designer tokens are not accepted: the runtime has its own accounts.
 */
@Injectable()
export class RuntimeViewerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly runtimeAuth: RuntimeAuthService,
    private readonly policies: RuntimePolicyService,
  ) {}

  async resolve(
    projectId: string,
    token: string | undefined,
  ): Promise<RuntimeViewer> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    const policy = await this.policies.current(projectId);

    if (!token) {
      if (policy.mode === 'PUBLIC') return anonymousViewer(projectId, policy);
      throw new UnauthorizedException(RUNTIME_LOGIN_REQUIRED);
    }
    const payload = await this.runtimeAuth.verifyAccessToken(token);
    const viewer = payload
      ? await this.fromRuntimePayload(projectId, payload, policy)
      : undefined;
    if (!viewer) throw new UnauthorizedException(RUNTIME_LOGIN_REQUIRED);
    return viewer;
  }

  /** Viewer of a runtime access token; undefined when the token is not valid for this project anymore. */
  async fromRuntimePayload(
    projectId: string,
    payload: RuntimeJwtPayload,
    policy?: RuntimeAccessPolicy,
  ): Promise<RuntimeViewer | undefined> {
    if (payload.pid !== projectId) return undefined;
    const account = await this.runtimeAuth.tokenAccount(payload);
    if (!account) return undefined;
    const rules = policy ?? (await this.policies.current(projectId));
    const role = rules.roles.find((item) => item.id === account.roleId) ?? null;
    const permissions = role?.permissions ?? [];
    return {
      kind: 'runtime',
      projectId,
      mode: rules.mode,
      roleId: account.roleId,
      role,
      permissions,
      canWrite: permissions.includes('tags.write'),
      userId: account.id,
      employeeCode: account.employeeCode,
    };
  }
}

function anonymousViewer(
  projectId: string,
  policy: RuntimeAccessPolicy,
): RuntimeViewer {
  return {
    kind: 'anonymous',
    projectId,
    mode: policy.mode,
    roleId: null,
    role: null,
    permissions: [],
    canWrite: false,
  };
}
