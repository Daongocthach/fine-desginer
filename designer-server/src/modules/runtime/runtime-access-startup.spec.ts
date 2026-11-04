import { Prisma } from '@prisma/client';
import { buildRoleView } from './runtime-access.service';

describe('signed-in startup screen selection', () => {
  const login = 'login';
  const plant = 'plant';
  const line = 'line';
  function selected(
    roleId: string | null,
    startup: string | null = null,
    projectDefault = login,
    screens = [login, plant, line],
  ) {
    const snapshot = {
      project: { defaultScreenId: projectDefault },
      screens: screens.map((id) => ({ id })),
      runtimeAccess: { loginScreenId: login },
    } as unknown as Prisma.JsonValue;
    return (
      buildRoleView('release', snapshot, roleId, startup).snapshot as {
        project: { defaultScreenId: string };
      }
    ).project.defaultScreenId;
  }

  it('skips a project default that is the sign-in screen', () => {
    expect(selected('viewer')).toBe(plant);
  });
  it('skips a role startup that is the sign-in screen', () => {
    expect(selected('viewer', login, line)).toBe(line);
  });
  it('prefers an allowed role startup over the project default', () => {
    expect(selected('viewer', line, plant)).toBe(line);
  });
  it('falls back past forbidden or missing startup screens', () => {
    const snapshot = {
      project: { defaultScreenId: 'restricted' },
      screens: [
        { id: login },
        { id: 'restricted', config: { access: { allowedRoleIds: ['admin'] } } },
        { id: plant },
      ],
      runtimeAccess: { loginScreenId: login },
    } as unknown as Prisma.JsonValue;
    const view = buildRoleView('release', snapshot, 'viewer', 'missing');
    expect(
      (view.snapshot as { project: { defaultScreenId: string } }).project
        .defaultScreenId,
    ).toBe(plant);
  });
  it('uses sign-in only when it is the only allowed screen', () => {
    expect(selected('viewer', null, login, [login])).toBe(login);
  });
  it('keeps anonymous startup selection unchanged', () => {
    expect(selected(null)).toBe(login);
    expect(selected(null, login, plant)).toBe(login);
    expect(selected(null, null, plant)).toBe(plant);
  });
  it('skips frame (master) screens when falling back', () => {
    const snapshot = {
      project: { defaultScreenId: login },
      screens: [
        { id: login },
        { id: 'frame' },
        { id: plant, config: { masterScreenId: 'frame' } },
      ],
      runtimeAccess: { loginScreenId: login },
    } as unknown as Prisma.JsonValue;
    const view = buildRoleView('release', snapshot, 'viewer');
    expect(
      (view.snapshot as { project: { defaultScreenId: string } }).project
        .defaultScreenId,
    ).toBe(plant);
  });
  it('returns an empty default when no screens are allowed', () => {
    expect(selected('viewer', null, login, [])).toBe('');
  });
});
