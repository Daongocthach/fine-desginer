import { ForbiddenException } from '@nestjs/common';
import type { RuntimeAccountsStore } from '../runtime-store/runtime-accounts.store';
import { RuntimeAccountsService } from './runtime-accounts.service';
import type { RuntimePolicyService } from './runtime-policy';
import type { RuntimeViewer } from './runtime-viewer.interface';

const PROJECT = '00000000-0000-4000-8000-000000000001';
const roles = [
  {
    id: 'viewer',
    code: 'VIEWER',
    name: 'Viewer',
    permissions: [],
    startupScreenId: null,
  },
  {
    id: 'supervisor',
    code: 'SUP',
    name: 'Supervisor',
    permissions: ['alarms.ack', 'users.view', 'users.manage'],
    startupScreenId: null,
  },
  {
    id: 'engineer',
    code: 'ENG',
    name: 'Engineer',
    permissions: ['tags.write', 'alarms.ack', 'users.manage'],
    startupScreenId: null,
  },
];

function setup(targetRoleId: string) {
  const account = { id: 'target', employeeCode: 'E2', roleId: targetRoleId };
  const accounts = {
    findById: jest.fn().mockResolvedValue(account),
    updateUser: jest.fn().mockResolvedValue(account),
    logEvent: jest.fn().mockResolvedValue(undefined),
  };
  const policies = { current: jest.fn().mockResolvedValue({ roles }) };
  const service = new RuntimeAccountsService(
    accounts as unknown as RuntimeAccountsStore,
    policies as unknown as RuntimePolicyService,
  );
  return { service, accounts };
}

const supervisor = {
  kind: 'runtime',
  projectId: PROJECT,
  roleId: 'supervisor',
  role: roles[1],
  permissions: roles[1].permissions,
  canWrite: false,
  userId: 'manager',
  employeeCode: 'E1',
} as RuntimeViewer;

describe('RuntimeAccountsService.update', () => {
  it('manages accounts whose role has no more permissions', async () => {
    const { service, accounts } = setup('viewer');
    await service.update(supervisor, 'target', { roleId: 'supervisor' });
    expect(accounts.updateUser).toHaveBeenCalled();
  });

  it('does not reset the password of an account with more permissions', async () => {
    const { service, accounts } = setup('engineer');
    await expect(
      service.update(supervisor, 'target', { password: 'new-password' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(accounts.updateUser).not.toHaveBeenCalled();
  });

  it('does not assign a role with more permissions', async () => {
    const { service, accounts } = setup('viewer');
    await expect(
      service.update(supervisor, 'target', { roleId: 'engineer' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(accounts.updateUser).not.toHaveBeenCalled();
  });
});
