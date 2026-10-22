import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { RuntimeAccountsStore } from '../runtime-store/runtime-accounts.store';
import { UpdateRuntimeAccountDto } from './dto/runtime-accounts.dto';
import { serializeRuntimeAccount } from './runtime-auth.service';
import { RuntimePolicyService } from './runtime-policy';
import type { RuntimeViewer } from './runtime-viewer.interface';

/**
 * Runtime accounts managed from inside the runtime by roles with
 * `users.view` / `users.manage`. Roles are those of the active release.
 */
@Injectable()
export class RuntimeAccountsService {
  constructor(
    private readonly accounts: RuntimeAccountsStore,
    private readonly policies: RuntimePolicyService,
  ) {}

  async list(viewer: RuntimeViewer) {
    assertPermission(viewer, 'users.view');
    const [accounts, policy] = await Promise.all([
      this.accounts.listUsers(viewer.projectId),
      this.policies.current(viewer.projectId),
    ]);
    return {
      roles: policy.roles.map(({ id, code, name }) => ({ id, code, name })),
      users: accounts.map((account) => serializeRuntimeAccount(account, policy)),
    };
  }

  /** Approve, lock, change the role of or reset the password of an account (not one's own). */
  async update(viewer: RuntimeViewer, userId: string, dto: UpdateRuntimeAccountDto) {
    assertPermission(viewer, 'users.manage');
    if (userId === viewer.userId)
      throw new ForbiddenException('You cannot change your own account here');
    const policy = await this.policies.current(viewer.projectId);
    if (dto.roleId && !policy.roles.some((role) => role.id === dto.roleId))
      throw new BadRequestException('Role does not belong to this project');
    const account = await this.accounts.updateUser(viewer.projectId, userId, {
      roleId: dto.roleId,
      status: dto.status,
      passwordHash: dto.password ? await bcrypt.hash(dto.password, 12) : undefined,
      revokeTokens: Boolean(dto.password) || (dto.status !== undefined && dto.status !== 'ACTIVE'),
    });
    if (!account) throw new NotFoundException('Runtime user not found');
    await this.accounts.logEvent(viewer.projectId, {
      userId: account.id,
      employeeCode: account.employeeCode,
      action: 'account_updated',
      detail: {
        by: viewer.employeeCode ?? null,
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.roleId ? { roleId: dto.roleId } : {}),
        ...(dto.password ? { passwordReset: true } : {}),
      },
    });
    return serializeRuntimeAccount(account, policy);
  }
}

function assertPermission(viewer: RuntimeViewer, permission: 'users.view' | 'users.manage') {
  // Managing implies seeing the list.
  const allowed =
    viewer.permissions.includes(permission) ||
    (permission === 'users.view' && viewer.permissions.includes('users.manage'));
  if (!allowed) throw new ForbiddenException('Your role cannot manage runtime accounts');
}
