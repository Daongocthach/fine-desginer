import {
  withoutRuntimeAuth,
  withoutRetiredActions,
  isRetiredRuntimeAction,
} from './runtime-retired';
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

  describe('withoutRetiredActions', () => {
    it('returns empty array when given null or undefined', () => {
      expect(withoutRetiredActions(null)).toEqual([]);
      expect(withoutRetiredActions(undefined)).toEqual([]);
    });

    it('filters out retired runtime auth actions by action or type, case-insensitively', () => {
      const actions = [
        { event: 'click', type: 'login' },
        { event: 'CLICK', action: 'LOGOUT' },
        { event: 'click', action: 'sign_in' },
        { event: 'click', type: 'Sign-Out' },
        { event: 'click', action: 'REGISTER' },
        { event: 'click', type: 'manage accounts' },
        { event: 'click', action: 'NAVIGATE_SCREEN', target: 's1' },
        { event: 'click', type: 'navigate', target: 's2' },
        { event: 'click', action: 'FOO' },
      ];

      const filtered = withoutRetiredActions(actions);
      expect(filtered).toEqual([
        { event: 'click', action: 'NAVIGATE_SCREEN', target: 's1' },
        { event: 'click', type: 'navigate', target: 's2' },
        { event: 'click', action: 'FOO' },
      ]);
    });
  });
});
