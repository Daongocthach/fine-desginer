import { withoutRuntimeAuth, isRetiredRuntimeAction } from './runtime-retired';
import { ACTION_TYPES } from './script-actions';

describe('retired runtime authentication compatibility', () => {
  it('ignores historical actions and aliases, retaining other actions and source code', () => {
    const old = {
      runtimeAccess: { roles: [{ id: 'operator' }] },
      runtimeRoles: 'malformed legacy data',
      screens: [{ config: { access: { allowedRoleIds: ['operator'] } } }],
      eventHandlers: [
        'LOGIN',
        'SIGN_IN',
        'sign-out',
        'REGISTER',
        'MANAGE_ACCOUNTS',
        'LOGOUT',
      ].map((action) => ({ action })),
      actions: [
        { type: 'LOGIN' },
        { type: 'NOTIFY', config: { message: 'hello' } },
      ],
      source: 'runtime.login();',
    };
    expect(withoutRuntimeAuth(old)).toEqual({
      screens: [{ config: { access: {} } }],
      eventHandlers: [],
      actions: [{ type: 'NOTIFY', config: { message: 'hello' } }],
      source: old.source,
    });
    expect(old.actions).toHaveLength(2);
    expect(old).toHaveProperty('runtimeAccess');
    for (const action of old.eventHandlers) {
      expect(isRetiredRuntimeAction(action.action)).toBe(true);
      expect(ACTION_TYPES).not.toContain(action.action);
    }
  });
});
