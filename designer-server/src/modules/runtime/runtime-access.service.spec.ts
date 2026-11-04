import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import type { DatabaseQueryService } from '../database-connections/query/database-query.service';
import type { ReleasesService } from '../hmi/releases.service';
import { buildRoleView, RuntimeAccessService } from './runtime-access.service';
import type { RuntimeViewer } from './runtime-viewer.interface';
import {
  filterWidgetsForRole,
  tagListScope,
  widgetAllowed,
} from './widget-access';

const OPERATOR = '00000000-0000-4000-8000-0000000000a1';
const VIEWER = '00000000-0000-4000-8000-0000000000a2';
const TAG_READ = '00000000-0000-4000-8000-0000000000b1';
const TAG_WRITE = '00000000-0000-4000-8000-0000000000b2';
const TAG_PANEL = '00000000-0000-4000-8000-0000000000b3';

function widget(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    type: 'TEXT',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    config: {},
    bindings: [],
    actions: [],
    ...extra,
  };
}

describe('widget access', () => {
  it('shows widgets without restriction to every role and anonymous viewers', () => {
    expect(widgetAllowed({}, null)).toBe(true);
    expect(widgetAllowed({ access: {} }, VIEWER)).toBe(true);
  });

  it('shows restricted widgets only to the listed roles', () => {
    const config = { access: { allowedRoleIds: [OPERATOR] } };
    expect(widgetAllowed(config, OPERATOR)).toBe(true);
    expect(widgetAllowed(config, VIEWER)).toBe(false);
    expect(widgetAllowed(config, null)).toBe(false);
    // An empty list hides the widget from everyone.
    expect(widgetAllowed({ access: { allowedRoleIds: [] } }, OPERATOR)).toBe(
      false,
    );
  });

  it('hides the children of a hidden container', () => {
    const rows = [
      widget('panel', {
        type: 'PANEL',
        config: { access: { allowedRoleIds: [OPERATOR] } },
      }),
      widget('child', { parentWidgetId: 'panel' }),
      widget('free'),
    ];
    expect(filterWidgetsForRole(rows, VIEWER).map((row) => row.id)).toEqual([
      'free',
    ]);
    expect(filterWidgetsForRole(rows, OPERATOR).map((row) => row.id)).toEqual([
      'panel',
      'child',
      'free',
    ]);
  });
});

describe('buildRoleView', () => {
  const snapshot = {
    format: 2,
    screens: [{ id: 'screen', width: 800, height: 600 }],
    documents: { screen: { nodes: { secret: {} } } },
    components: { 'c@1': {} },
    writableTagIds: [TAG_WRITE],
    widgetsByScreen: {
      screen: [
        widget('value', {
          bindings: [
            { property: 'text', tagId: TAG_READ, bindingType: 'READ' },
          ],
        }),
        widget('button', {
          type: 'BUTTON',
          config: { access: { allowedRoleIds: [OPERATOR] } },
          actions: [
            {
              event: 'click',
              action: 'WRITE_TAG',
              target: TAG_WRITE,
              config: { value: 1 },
            },
          ],
        }),
        widget('panel', {
          type: 'PANEL',
          config: { access: { allowedRoleIds: [OPERATOR] } },
        }),
        widget('inside', {
          parentWidgetId: 'panel',
          bindings: [
            { property: 'text', tagId: TAG_PANEL, bindingType: 'READ' },
          ],
        }),
      ],
    },
    translations: [
      { widgetId: 'value', property: 'text', locale: 'en', value: 'Value' },
      { widgetId: 'button', property: 'text', locale: 'en', value: 'Start' },
    ],
  } as unknown as Prisma.JsonValue;

  it('lets only roles that see an alarm engine list read alarms', () => {
    const alarms = {
      screens: [{ id: 'screen' }],
      widgetsByScreen: {
        screen: [
          widget('tag-alarms', { type: 'ALARM_LIST', config: {} }),
          widget('alarms', {
            type: 'ALARM_LIST',
            config: {
              source: 'server',
              access: { allowedRoleIds: [OPERATOR] },
            },
          }),
        ],
      },
    } as unknown as Prisma.JsonValue;
    expect(buildRoleView('release', alarms, OPERATOR).showsAlarms).toBe(true);
    expect(buildRoleView('release', alarms, VIEWER).showsAlarms).toBe(false);
    expect(buildRoleView('release', alarms, null).showsAlarms).toBe(false);
  });

  it('lets roles read alarms when they run alarm actions or alarm events', () => {
    const ack = {
      screens: [{ id: 'screen' }],
      widgetsByScreen: {
        screen: [
          widget('ack', {
            type: 'BUTTON',
            config: { access: { allowedRoleIds: [OPERATOR] } },
            actions: [{ event: 'CLICK', action: 'ACK_ALARMS', config: {} }],
          }),
        ],
      },
    } as unknown as Prisma.JsonValue;
    expect(buildRoleView('release', ack, OPERATOR).showsAlarms).toBe(true);
    expect(buildRoleView('release', ack, VIEWER).showsAlarms).toBe(false);
    const handler = {
      screens: [{ id: 'screen' }],
      widgetsByScreen: { screen: [] },
      eventHandlers: [
        {
          screenId: 'screen',
          event: 'ALARM_RAISED',
          action: 'NOTIFY',
          config: { message: 'Alarm' },
        },
      ],
    } as unknown as Prisma.JsonValue;
    expect(buildRoleView('release', handler, null).showsAlarms).toBe(true);
  });

  it('removes hidden widgets, their tags and translations for a lower role', () => {
    const view = buildRoleView('release', snapshot, VIEWER);
    const result = view.snapshot as unknown as {
      widgetsByScreen: Record<string, Array<{ id: string }>>;
      translations: Array<{ widgetId: string }>;
      documents: object;
      components: object;
      writableTagIds: string[];
    };
    expect(result.widgetsByScreen.screen.map((row) => row.id)).toEqual([
      'value',
    ]);
    expect(result.translations.map((item) => item.widgetId)).toEqual(['value']);
    expect(result.documents).toEqual({});
    expect(result.components).toEqual({});
    expect(result.writableTagIds).toEqual([]);
    expect([...view.readableTagIds]).toEqual([TAG_READ]);
    expect(view.writableTagIds.size).toBe(0);
  });

  it('keeps the restricted widgets and their tags for an allowed role', () => {
    const view = buildRoleView('release', snapshot, OPERATOR);
    const rows = (
      view.snapshot as unknown as {
        widgetsByScreen: Record<string, Array<{ id: string }>>;
      }
    ).widgetsByScreen.screen;
    expect(rows.map((row) => row.id)).toEqual([
      'value',
      'button',
      'panel',
      'inside',
    ]);
    expect([...view.readableTagIds].sort()).toEqual(
      [TAG_READ, TAG_WRITE, TAG_PANEL].sort(),
    );
    expect([...view.writableTagIds]).toEqual([TAG_WRITE]);
  });
});

describe('runtime write access', () => {
  const PROJECT = '00000000-0000-4000-8000-0000000000c1';
  const SWITCH_TAG = '00000000-0000-4000-8000-0000000000e1';
  const LAMP_TAG = '00000000-0000-4000-8000-0000000000e2';
  const RADIO_TAG = '00000000-0000-4000-8000-0000000000e3';
  const CHECKS_TAG = '00000000-0000-4000-8000-0000000000e4';
  const SETPOINT = '00000000-0000-4000-8000-0000000000e5';
  const write = (property: string, tagId: string, bindingType: string) => ({
    property,
    tagId,
    bindingType,
  });
  const snapshot = {
    format: 2,
    screens: [{ id: 'screen', width: 800, height: 600 }],
    writableTagIds: [SWITCH_TAG, LAMP_TAG, RADIO_TAG, CHECKS_TAG, SETPOINT],
    widgetsByScreen: {
      screen: [
        widget('switch', {
          type: 'SWITCH',
          bindings: [write('value', SWITCH_TAG, 'TWO_WAY')],
        }),
        widget('lamp', {
          type: 'SWITCH',
          bindings: [write('value', LAMP_TAG, 'READ')],
        }),
        widget('radio', {
          type: 'RADIO_GROUP',
          bindings: [write('value', RADIO_TAG, 'WRITE')],
        }),
        widget('checks', {
          type: 'CHECKBOX_GROUP',
          bindings: [write('value', CHECKS_TAG, 'TWO_WAY')],
        }),
        widget('setpoint', {
          type: 'NUMERIC_INPUT',
          config: { min: 0, max: 100 },
          bindings: [write('value', SETPOINT, 'TWO_WAY')],
        }),
        widget('wide', {
          type: 'NUMERIC_INPUT',
          config: { min: 0, max: 1000, access: { allowedRoleIds: [OPERATOR] } },
          bindings: [write('value', SETPOINT, 'TWO_WAY')],
        }),
      ],
    },
  } as unknown as Prisma.JsonValue;

  it('counts write and two-way bindings as written tags, not read ones', () => {
    const view = buildRoleView('release', snapshot, VIEWER);
    expect([...view.writableTagIds].sort()).toEqual(
      [SWITCH_TAG, RADIO_TAG, CHECKS_TAG, SETPOINT].sort(),
    );
    expect(view.writableTagIds.has(LAMP_TAG)).toBe(false);
    expect(view.readableTagIds.has(LAMP_TAG)).toBe(true);
  });

  it('derives the write limits from the widgets the role sees', () => {
    expect(
      buildRoleView('release', snapshot, VIEWER).writeLimits.get(SETPOINT),
    ).toEqual({ min: 0, max: 100 });
    expect(
      buildRoleView('release', snapshot, OPERATOR).writeLimits.get(SETPOINT),
    ).toEqual({ min: 0, max: 1000 });
    expect(
      buildRoleView('release', snapshot, VIEWER).writeLimits.get(SWITCH_TAG),
    ).toBeNull();
  });

  function service(active: () => Promise<unknown>) {
    const releases = {
      active: jest.fn(active),
    } as unknown as ReleasesService;
    return {
      access: new RuntimeAccessService(
        releases,
        {} as PrismaService,
        {} as DatabaseQueryService,
      ),
      releases,
    };
  }
  const viewer = (roleId: string | null) =>
    ({ projectId: PROJECT, roleId, role: null }) as unknown as RuntimeViewer;

  it('limits viewers by the widgets their role sees', async () => {
    const { access, releases } = service(() =>
      Promise.resolve({ id: 'release', snapshot }),
    );
    expect((await access.writeLimits(viewer(VIEWER))).get(SETPOINT)).toEqual({
      min: 0,
      max: 100,
    });
    const operator = await access.writeLimits(viewer(OPERATOR));
    expect(operator.get(SETPOINT)).toEqual({ min: 0, max: 1000 });
    // Cached per release and role.
    expect(await access.writeLimits(viewer(OPERATOR))).toBe(operator);
    expect(releases.active).toHaveBeenCalledWith(PROJECT);
  });

  it('has no limits without an active release', async () => {
    const { access } = service(() =>
      Promise.reject(new NotFoundException('No release')),
    );
    expect((await access.writeLimits(viewer(VIEWER))).size).toBe(0);
    expect((await access.writeLimits(viewer(null))).size).toBe(0);
  });
});

describe('tag list tables', () => {
  const PROJECT = '00000000-0000-4000-8000-0000000000c1';
  const DS = '00000000-0000-4000-8000-0000000000d1';
  const LISTED = '00000000-0000-4000-8000-0000000000b9';
  const OTHER = '00000000-0000-4000-8000-0000000000b8';
  const table = (id: string, config: Record<string, unknown>) =>
    widget(id, { type: 'TAG_TABLE', config: { rowSource: 'tags', ...config } });
  const snapshot = {
    format: 2,
    screens: [{ id: 'screen', width: 800, height: 600 }],
    widgetsByScreen: {
      screen: [
        widget('value', {
          bindings: [
            { property: 'text', tagId: TAG_READ, bindingType: 'READ' },
          ],
        }),
        table('list', { tagFilter: ' Tag0 ', tagDatasourceId: DS }),
        table('secret', {
          tagFilter: 'Secret',
          access: { allowedRoleIds: [OPERATOR] },
        }),
      ],
    },
  } as unknown as Prisma.JsonValue;

  function service(found: string[] = []) {
    const releases = {
      active: jest.fn().mockResolvedValue({ id: 'release', snapshot }),
    } as unknown as ReleasesService;
    const findMany = jest
      .fn()
      .mockResolvedValue(found.map((id) => ({ id, name: id })));
    const count = jest.fn().mockResolvedValue(found.length);
    const prisma = {
      tag: { findMany, count },
      $transaction: (queries: Promise<unknown>[]) => Promise.all(queries),
    } as unknown as PrismaService;
    return {
      access: new RuntimeAccessService(
        releases,
        prisma,
        {} as DatabaseQueryService,
      ),
      findMany,
    };
  }
  const viewer = (roleId: string | null) =>
    ({ projectId: PROJECT, roleId, role: null }) as unknown as RuntimeViewer;

  it('reads the filter of tag list mode only', () => {
    expect(tagListScope({ type: 'TAG_TABLE', config: {} })).toBeUndefined();
    expect(
      tagListScope({
        type: 'TAG_TABLE',
        config: {
          rowSource: 'tags',
          tagFilter: ' x ',
          tagDatasourceId: 'not-a-uuid',
          tagColumns: ['name', 'bogus', 'address'],
        },
      }),
    ).toEqual({ q: 'x', columns: ['name', 'address'] });
  });

  it('lists the tables a role sees', () => {
    expect([
      ...buildRoleView('release', snapshot, VIEWER).tagScopes.keys(),
    ]).toEqual(['list']);
    expect([
      ...buildRoleView('release', snapshot, OPERATOR).tagScopes.keys(),
    ]).toEqual(['list', 'secret']);
  });

  it('accepts listed tags with the table filter and drops the others', async () => {
    const { access, findMany } = service([LISTED]);
    await expect(
      access.readableTagIds(viewer(VIEWER), [TAG_READ, LISTED, OTHER]),
    ).resolves.toEqual([TAG_READ, LISTED]);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        id: { in: [LISTED, OTHER] },
        OR: [
          expect.objectContaining({
            projectId: PROJECT,
            // Own connection or its pre-028 shared id (release snapshots).
            datasource: {
              OR: [{ id: DS }, { legacyIds: { some: { legacyId: DS } } }],
            },
          }),
        ],
      },
      select: { id: true },
    });
  });

  it('does not query when every tag is bound', async () => {
    const { access, findMany } = service();
    await expect(
      access.readableTagIds(viewer(VIEWER), [TAG_READ]),
    ).resolves.toEqual([TAG_READ]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('pages the tags of a visible table and refuses hidden ones', async () => {
    const { access, findMany } = service([LISTED]);
    await expect(
      access.tagListPage(viewer(VIEWER), {
        widgetId: 'list',
        offset: 20,
        limit: 20,
      }),
    ).resolves.toEqual({
      items: [{ id: LISTED, name: LISTED }],
      total: 1,
      offset: 20,
      limit: 20,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 20,
        take: 20,
        select: expect.objectContaining({ address: false }),
      }),
    );
    await expect(
      access.tagListPage(viewer(VIEWER), {
        widgetId: 'secret',
        offset: 0,
        limit: 20,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    // Roles listed by the table see it.
    await expect(
      access.tagListPage(viewer(OPERATOR), {
        widgetId: 'secret',
        offset: 0,
        limit: 20,
      }),
    ).resolves.toMatchObject({ total: 1 });
  });
});

describe('screen access', () => {
  const MAIN = 'screen-main';
  const ADMIN_SCREEN = 'screen-admin';
  const LINE = 'screen-line';
  const snapshot = {
    format: 2,
    project: { id: 'project', defaultScreenId: ADMIN_SCREEN },
    screens: [
      {
        id: ADMIN_SCREEN,
        width: 800,
        height: 600,
        config: { access: { allowedRoleIds: [OPERATOR] } },
      },
      { id: MAIN, width: 800, height: 600, config: {} },
      {
        id: LINE,
        width: 800,
        height: 600,
        config: { access: { allowedRoleIds: [OPERATOR, VIEWER] } },
      },
    ],
    widgetsByScreen: {
      [ADMIN_SCREEN]: [
        widget('secret', {
          bindings: [
            { property: 'text', tagId: TAG_PANEL, bindingType: 'READ' },
          ],
        }),
      ],
      [MAIN]: [
        widget('value', {
          bindings: [
            { property: 'text', tagId: TAG_READ, bindingType: 'READ' },
          ],
        }),
      ],
      [LINE]: [],
    },
    eventHandlers: [
      { screenId: ADMIN_SCREEN, event: 'OPEN', actions: [] },
      { screenId: MAIN, event: 'SCREEN_OPEN', actions: [] },
      // Retired project-level handler of an older release.
      { screenId: null, event: 'START', actions: [] },
    ],
    runtimeAccess: { mode: 'PROJECT' },
  } as unknown as Prisma.JsonValue;
  type Filtered = {
    project: { defaultScreenId: string };
    screens: Array<{ id: string }>;
    widgetsByScreen: Record<string, unknown[]>;
    eventHandlers: Array<{ screenId: string | null }>;
    runtimeAccess?: unknown;
  };
  const filtered = (roleId: string | null, startup: string | null = null) =>
    buildRoleView('release', snapshot, roleId, startup)
      .snapshot as unknown as Filtered;

  it('removes the screens of other roles with their widgets, tags and handlers', () => {
    const view = filtered(VIEWER);
    expect(view.screens.map((screen) => screen.id)).toEqual([MAIN, LINE]);
    expect(Object.keys(view.widgetsByScreen).sort()).toEqual(
      [LINE, MAIN].sort(),
    );
    expect(view.eventHandlers).toEqual([
      expect.objectContaining({ screenId: MAIN }),
    ]);
    const tags = buildRoleView('release', snapshot, VIEWER).readableTagIds;
    expect(tags.has(TAG_READ)).toBe(true);
    expect(tags.has(TAG_PANEL)).toBe(false);
    // Anonymous viewers only see unrestricted screens.
    expect(filtered(null).screens.map((screen) => screen.id)).toEqual([MAIN]);
    // The access rules themselves never reach the browser.
    expect(view.runtimeAccess).toBeUndefined();
  });

  it('opens the role startup screen, else the project one, else the first allowed screen', () => {
    expect(filtered(OPERATOR, LINE).project.defaultScreenId).toBe(LINE);
    expect(filtered(OPERATOR).project.defaultScreenId).toBe(ADMIN_SCREEN);
    // The project startup screen is not allowed: first allowed screen; a forbidden startup is ignored.
    expect(filtered(VIEWER, ADMIN_SCREEN).project.defaultScreenId).toBe(MAIN);
  });

  it('has no startup screen when the role may open none', () => {
    const only = {
      screens: [
        {
          id: ADMIN_SCREEN,
          config: { access: { allowedRoleIds: [OPERATOR] } },
        },
      ],
      widgetsByScreen: { [ADMIN_SCREEN]: [] },
      project: { defaultScreenId: ADMIN_SCREEN },
    } as unknown as Prisma.JsonValue;
    const view = buildRoleView('release', only, VIEWER)
      .snapshot as unknown as Filtered;
    expect(view.screens).toEqual([]);
    expect(view.project.defaultScreenId).toBe('');
  });
});

describe('sign-in screen', () => {
  const LOGIN = 'screen-login';
  const PLANT = 'screen-plant';
  const snapshot = {
    project: { id: 'project', defaultScreenId: PLANT },
    screens: [
      { id: LOGIN, config: {} },
      { id: PLANT, config: { access: { allowedRoleIds: [OPERATOR] } } },
    ],
    widgetsByScreen: { [LOGIN]: [], [PLANT]: [] },
    runtimeAccess: { loginScreenId: LOGIN },
  } as unknown as Prisma.JsonValue;
  const project = (roleId: string | null) =>
    (
      buildRoleView('release', snapshot, roleId).snapshot as unknown as {
        project: { defaultScreenId: string; loginScreenId: string | null };
      }
    ).project;

  it('opens the sign-in screen for viewers who may not open the startup screen', () => {
    expect(project(null)).toMatchObject({
      defaultScreenId: LOGIN,
      loginScreenId: LOGIN,
    });
    expect(project(OPERATOR)).toMatchObject({
      defaultScreenId: PLANT,
      loginScreenId: LOGIN,
    });
  });
});
