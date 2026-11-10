import { arrange, findFreeArea } from './layout';
import { lintScreen } from './screen-lint';
import {
  equipmentKeys,
  matchRole,
  matchRoles,
  normalizeText,
} from './tag-roles';
import { describeTools, runTool } from './agent-tools';
import { applyDesignOperations } from './design-operations';
import {
  fakePrisma,
  tag,
  workspace,
  DATASOURCE_ID,
  SCREEN_ID,
} from './testing/agent-fixtures';

const P101_RUN = '10000000-0000-4000-8000-000000000001';
const P101_FAULT = '10000000-0000-4000-8000-000000000002';
const P101_SPEED = '10000000-0000-4000-8000-000000000003';
const P102_RUN = '10000000-0000-4000-8000-000000000004';
const TANK_LEVEL = '10000000-0000-4000-8000-000000000005';
const ODD_NAME = '10000000-0000-4000-8000-000000000006';
const P102_SPEED = '10000000-0000-4000-8000-000000000007';

const TAGS = [
  tag(P101_RUN, 'P101_Run'),
  tag(P101_FAULT, 'BOM1_P101_LOI'),
  tag(P101_SPEED, 'P101.TocDo', 'Float', 'Hz'),
  tag(P102_RUN, 'P102_Run'),
  tag(TANK_LEVEL, 'TK01 Muc nuoc', 'Double', '%'),
  tag(ODD_NAME, 'DB10.DBX4.1'),
  tag(P102_SPEED, 'P102.TocDo', 'Float', 'Hz'),
];

const widget = (
  id: string,
  name: string,
  type: string,
  x = 0,
  y = 0,
  extra: object = {},
) => ({
  id,
  name,
  type,
  position: { x, y, width: 100, height: 60, rotation: 0, zIndex: 0 },
  visible: true,
  locked: false,
  config: {},
  bindings: [],
  actions: [],
  ...extra,
});

describe('tag roles', () => {
  it('normalizes Vietnamese text and camelCase', () => {
    expect(normalizeText('Bơm P101 TốcĐộ')).toBe('bom p101 toc do');
    expect(equipmentKeys('Bơm P-101')).toContain('p101');
  });

  it('finds role tags of an equipment without a naming convention', () => {
    const result = matchRoles(TAGS, ['run', 'fault', 'speed'], {
      equipment: 'Bơm P101',
    });
    expect(result.run.best?.tagId).toBe(P101_RUN);
    expect(result.fault.best?.tagId).toBe(P101_FAULT);
    expect(result.speed.best?.tagId).toBe(P101_SPEED);
  });

  it('prefers the named equipment and reports nothing for unrelated roles', () => {
    expect(matchRole(TAGS, 'run', { equipment: 'P102' })[0].tagId).toBe(
      P102_RUN,
    );
    expect(
      matchRoles(TAGS, ['pressure'], { equipment: 'P101' }).pressure.best,
    ).toBeUndefined();
  });

  it('matches levels by unit and Vietnamese words', () => {
    expect(matchRole(TAGS, 'level', { equipment: 'TK01' })[0].tagId).toBe(
      TANK_LEVEL,
    );
  });
});

describe('layout', () => {
  const boxes = [
    { id: 'a', x: 10, y: 10, width: 50, height: 20 },
    { id: 'b', x: 200, y: 40, width: 50, height: 40 },
    { id: 'c', x: 90, y: 90, width: 50, height: 20 },
  ];

  it('stacks a row with a gap', () => {
    const result = arrange(boxes, 'row', { gap: 10 });
    expect(result.map((item) => [item.id, item.x, item.y])).toEqual([
      ['a', 10, 10],
      ['b', 130, 10],
      ['c', 70, 10],
    ]);
  });

  it('aligns, distributes and snaps', () => {
    expect(arrange(boxes, 'align-left').every((item) => item.x === 10)).toBe(
      true,
    );
    const spread = arrange(boxes, 'distribute-horizontal');
    expect(spread.find((item) => item.id === 'c')!.x).toBe(105);
    expect(
      arrange([{ id: 'x', x: 13, y: 21, width: 50, height: 21 }], 'snap')[0],
    ).toMatchObject({
      x: 16,
      y: 24,
      height: 24,
    });
  });

  it('finds a free area that does not touch existing widgets', () => {
    const spot = findFreeArea(
      [{ id: 'a', x: 24, y: 24, width: 400, height: 300 }],
      { width: 200, height: 100 },
      {
        width: 1280,
        height: 720,
      },
    );
    expect(spot).toEqual({ x: 432, y: 24 });
    expect(
      findFreeArea(
        [],
        { width: 2000, height: 100 },
        { width: 1280, height: 720 },
      ),
    ).toBeNull();
  });
});

describe('screen lint', () => {
  it('scores out-of-bounds, overlaps, missing units and decorative red', () => {
    const report = lintScreen(
      {
        widgets: [
          widget('1', 'Value', 'NUMERIC_VALUE', 1250, 10, {
            bindings: [{ tagId: P101_SPEED, property: 'value' }],
          }),
          widget('2', 'A', 'TEXT', 100, 100),
          widget('3', 'B', 'TEXT', 110, 110, { config: { color: '#ef4444' } }),
          widget('4', 'Card', 'PANEL', 90, 90),
        ],
      },
      { width: 1280, height: 720 },
    );
    const rules = report.issues.map((issue) => issue.rule);
    expect(rules).toEqual(
      expect.arrayContaining([
        'out-of-bounds',
        'overlap',
        'missing-unit',
        'alarm-color',
      ]),
    );
    // The panel behind the texts is not an overlap.
    expect(
      report.issues.filter((issue) => issue.rule === 'overlap'),
    ).toHaveLength(1);
    expect(report.score).toBeLessThan(90);
  });

  const sized = (
    id: string,
    name: string,
    type: string,
    rect: [number, number, number, number],
    parentWidgetId: string | null = null,
  ) =>
    widget(id, name, type, rect[0], rect[1], {
      parentWidgetId,
      position: {
        x: rect[0],
        y: rect[1],
        width: rect[2],
        height: rect[3],
        rotation: 0,
        zIndex: 0,
      },
    });

  it('flags widgets drawn on the smallest card they are not children of', () => {
    const report = lintScreen(
      {
        widgets: [
          sized('r', 'Khu bơm', 'PANEL', [24, 24, 800, 600]),
          sized('c', 'Thẻ P-101', 'PANEL', [40, 40, 300, 200], 'r'),
          sized('v', 'Tốc độ', 'NUMERIC_VALUE', [56, 96, 160, 64]),
          sized('ok', 'Dòng điện', 'NUMERIC_VALUE', [56, 168, 160, 64], 'c'),
          sized('half', 'Nhãn', 'TEXT', [300, 220, 160, 40], 'r'),
        ],
      },
      { width: 1280, height: 720 },
    );
    const strays = report.issues.filter(
      (issue) => issue.rule === 'not-in-container',
    );
    expect(strays).toEqual([
      expect.objectContaining({ severity: 'warning', widgetIds: ['c', 'v'] }),
    ]);
    expect(strays[0].message).toContain('Thẻ P-101');
  });

  it('flags a screen of loose widgets but not one built from cards', () => {
    const loose = Array.from({ length: 6 }, (_, index) =>
      sized(`t${index}`, `Text ${index}`, 'TEXT', [
        24,
        24 + index * 64,
        160,
        40,
      ]),
    );
    const flat = lintScreen({ widgets: loose }, { width: 1280, height: 720 });
    expect(flat.issues.map((issue) => issue.rule)).toContain('flat-root');
    const layered = lintScreen(
      {
        widgets: [
          sized('card', 'Card', 'PANEL', [16, 16, 400, 440]),
          ...loose.map((item) => ({ ...item, parentWidgetId: 'card' })),
        ],
      },
      { width: 1280, height: 720 },
    );
    const rules = layered.issues.map((issue) => issue.rule);
    expect(rules).not.toContain('flat-root');
    expect(rules).not.toContain('not-in-container');
  });
});

describe('agent tools', () => {
  it('adds a pump as one SCADA icon in free space and binds it', async () => {
    const { draft, tools } = workspace([], fakePrisma(TAGS));
    const result = (await runTool(
      'add_equipment',
      { kind: 'pump', label: 'Bơm P101' },
      tools,
    )) as {
      ids: string[];
      bound: Record<string, string>;
      missing: string[];
    };
    expect(result.ids).toHaveLength(1);
    expect(Object.keys(result.bound).sort()).toEqual(['fault', 'run']);
    expect(result.missing).toEqual([]);
    expect(draft.widgets).toHaveLength(1);
    const pump = draft.widgets[0];
    expect(pump).toMatchObject({
      type: 'ICON',
      name: 'Bơm P101',
      config: {
        iconSet: 'scada',
        symbol: 'template-motor-pump',
        iconStatusProperty: 'running',
        animMode: 'condition',
      },
    });
    expect(pump.bindings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'running',
          tagId: P101_RUN,
          bindingType: 'READ',
        }),
        expect.objectContaining({ property: 'alarm', tagId: P101_FAULT }),
      ]),
    );
  });

  it('adds a valve as one SCADA icon bound to its open state', async () => {
    const { draft, tools } = workspace([], fakePrisma(TAGS));
    await runTool('add_equipment', { kind: 'valve', label: 'Van V1' }, tools);
    expect(draft.widgets).toHaveLength(1);
    expect(draft.widgets[0].config).toMatchObject({
      iconSet: 'scada',
      symbol: 'template-valve',
      iconStatusProperty: 'open',
    });
    expect(draft.widgets[0].config?.animMode).toBeUndefined();
  });

  it('auto-binds selected widgets by their names', async () => {
    const { draft, tools } = workspace(
      [
        widget('w1', 'Bơm P102', 'PUMP'),
        widget('w2', 'P102 tốc độ', 'NUMERIC_VALUE'),
      ],
      fakePrisma(TAGS),
      ['w1', 'w2'],
    );
    await runTool('auto_bind', {}, tools);
    expect(draft.widget('w1').bindings).toEqual([
      expect.objectContaining({ property: 'running', tagId: P102_RUN }),
    ]);
    expect(draft.widget('w2').bindings).toEqual([
      expect.objectContaining({ property: 'value', tagId: P102_SPEED }),
    ]);
  });

  it('rejects bindings to unknown tags or unsupported properties', async () => {
    const { tools } = workspace(
      [widget('w1', 'Pump', 'PUMP')],
      fakePrisma(TAGS),
    );
    await expect(
      runTool(
        'bind_tags',
        {
          bindings: [{ widgetId: 'w1', property: 'running', tagId: 'missing' }],
        },
        tools,
      ),
    ).rejects.toThrow('không có tag "missing"');
    await expect(
      runTool(
        'bind_tags',
        {
          bindings: [
            {
              widgetId: 'w1',
              property: 'unsupported_property',
              tagId: P101_RUN,
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('chỉ gắn được');
  });

  it('clones a group to another equipment and remaps its tags', async () => {
    const { draft, tools } = workspace(
      [
        widget('w1', 'P101 pump', 'PUMP', 10, 10, {
          bindings: [
            { tagId: P101_RUN, property: 'running', bindingType: 'READ' },
          ],
        }),
        widget('w2', 'P101 speed', 'NUMERIC_VALUE', 10, 80, {
          bindings: [
            { tagId: P101_SPEED, property: 'value', bindingType: 'READ' },
          ],
        }),
      ],
      fakePrisma(TAGS),
      ['w1', 'w2'],
    );
    const result = (await runTool(
      'clone_and_remap',
      { from: 'P101', to: 'P102', dx: 200 },
      tools,
    )) as {
      ids: string[];
      unmatchedBindings: string[];
    };
    expect(result.unmatchedBindings).toEqual([]);
    const clones = result.ids.map((id) => draft.widget(id));
    expect(clones.map((item) => item.name)).toEqual([
      'P102 pump',
      'P102 speed',
    ]);
    expect(clones[0].position?.x).toBe(210);
    expect(
      clones.flatMap((item) => item.bindings!.map((binding) => binding.tagId)),
    ).toEqual([P102_RUN, P102_SPEED]);
  });

  it('creates tags that can be bound before they exist', async () => {
    const { draft, tools } = workspace(
      [widget('w1', 'Level', 'TANK')],
      fakePrisma(TAGS),
    );
    const created = (await runTool(
      'create_tags',
      {
        tags: [
          {
            datasourceId: DATASOURCE_ID,
            name: 'TK02_Level',
            address: 'ns=2;s=TK02',
            dataType: 'Double',
            unit: '%',
          },
        ],
      },
      tools,
    )) as { created: { id: string }[] };
    await runTool(
      'bind_tags',
      {
        bindings: [
          { widgetId: 'w1', property: 'value', tagId: created.created[0].id },
        ],
      },
      tools,
    );
    expect(draft.tagOperations).toEqual([
      expect.objectContaining({
        type: 'CREATE_TAG',
        tagId: created.created[0].id,
      }),
    ]);
    expect(draft.pendingTags.has(created.created[0].id)).toBe(true);
    await expect(
      runTool(
        'create_tags',
        {
          tags: [
            {
              datasourceId: DATASOURCE_ID,
              name: 'P101_Run',
              address: 'x',
              dataType: 'Boolean',
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('đã có tag');
  });

  it('renames tags by pattern and refuses to delete tags in use', async () => {
    const { draft, tools } = workspace(
      [],
      fakePrisma(TAGS, [{ tagId: P101_RUN }]),
    );
    const renamed = (await runTool(
      'rename_tags',
      { find: 'P101', replace: 'Bom101' },
      tools,
    )) as { count: number };
    expect(renamed.count).toBe(3);
    const deleted = (await runTool(
      'delete_tags',
      { ids: [P101_RUN, ODD_NAME] },
      tools,
    )) as {
      deleted: string[];
      refusedInUse: string[];
    };
    expect(deleted.refusedInUse).toEqual(['Bom101_Run']);
    expect(deleted.deleted).toEqual(['DB10.DBX4.1']);
    expect(
      draft.tagOperations.filter((item) => item.type === 'DELETE_TAG'),
    ).toHaveLength(1);
  });

  it('reports tag issues', async () => {
    const { tools } = workspace(
      [],
      fakePrisma(
        [...TAGS, tag('10000000-0000-4000-8000-000000000099', 'p101_run')],
        [{ tagId: P101_RUN }],
      ),
    );
    const issues = (await runTool('find_tag_issues', {}, tools)) as {
      unused: { count: number };
      duplicateNames: unknown[][];
      numericWithoutUnit: { count: number };
    };
    expect(issues.unused.count).toBe(7);
    expect(issues.duplicateNames).toHaveLength(1);
    expect(issues.numericWithoutUnit.count).toBe(0);
  });

  it('checks every binding before applying and lists allowed properties', async () => {
    const { draft, tools } = workspace(
      [
        widget('w1', 'Bơm 1 Tốc độ', 'NUMERIC_VALUE'),
        widget('w2', 'Bơm 1', 'ICON'),
        widget('w3', 'Xu hướng', 'REALTIME_TREND'),
      ],
      fakePrisma(TAGS),
    );
    const message = await runTool(
      'bind_tags',
      {
        bindings: [
          { widgetId: 'w1', property: 'value', tagId: P101_SPEED },
          { widgetId: 'w2', property: 'level', tagId: P101_RUN },
          { widgetId: 'w2', property: 'speed', tagId: P101_RUN },
        ],
      },
      tools,
    ).then(
      () => '',
      (caught: Error) => caught.message,
    );
    expect(message).toContain('bindings[1]');
    expect(message).toContain('bindings[2]');
    expect(message).toContain('running');
    await expect(
      runTool(
        'bind_tags',
        { widgetId: 'w3', property: 'value', tagId: P101_SPEED },
        tools,
      ),
    ).rejects.toThrow('set_chart_series');
    expect(draft.widget('w1').bindings).toEqual([]);

    // Names resolve to ids, property case is forgiven, a flat item counts as one.
    await runTool(
      'bind_tags',
      { widgetId: 'Bơm 1 Tốc độ', property: 'Value', tagId: P101_SPEED },
      tools,
    );
    expect(draft.widget('w1').bindings).toEqual([
      expect.objectContaining({ property: 'value', tagId: P101_SPEED }),
    ]);
    await expect(
      runTool('bind_tags', { bindings: [] }, tools),
    ).resolves.toEqual({ bound: 0 });
    const summary = (await runTool('get_screen_summary', {}, tools)) as {
      bindable: Record<string, string[]>;
    };
    expect(summary.bindable.NUMERIC_VALUE).toEqual([
      'value',
      'visible',
      'color',
    ]);
    expect(summary.bindable.ICON).toContain('running');
    expect(summary.bindable.REALTIME_TREND).toEqual([]);
  });

  it('lists the widget catalog with each type use on demand', async () => {
    const { tools } = workspace([], fakePrisma(TAGS));
    const catalog = (await runTool('list_widget_types', {}, tools)) as {
      frameKeys: string[];
      widgets: { type: string; configKeys: string[] }[];
    };
    expect(catalog.frameKeys).toContain('radius:number');
    expect(catalog.widgets).toContainEqual({
      type: 'TEXT',
      use: 'titles, labels, status pills',
      size: '180x40',
      bindable: ['text', 'visible', 'color'],
      configKeys: expect.arrayContaining(['text:string', 'fontWeight:number']),
    });
    // Only designer palette types: no KPI card (NUMERIC_VALUE).
    expect(catalog.widgets.map((item) => item.type)).not.toContain('NUMERIC_VALUE');
    expect(catalog.widgets).toHaveLength(9);
  });

  it('adds SCADA symbols with their aspect ratio and rejects unknown ones', async () => {
    const { draft, tools } = workspace([], fakePrisma(TAGS));
    const { ids } = (await runTool(
      'add_widgets',
      {
        widgets: [
          {
            type: 'ICON',
            name: 'Bơm 01',
            x: 100,
            y: 100,
            width: 180,
            config: { iconSet: 'scada', symbol: 'template-motor-pump' },
          },
        ],
      },
      tools,
    )) as { ids: string[] };
    expect(draft.widget(ids[0]).position).toMatchObject({
      width: 180,
      height: 105,
    });
    await expect(
      runTool(
        'add_widgets',
        {
          widgets: [
            {
              type: 'ICON',
              name: 'X',
              config: { iconSet: 'scada', symbol: 'water-pump-3000' },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('template-raw-water-basin');
    const found = (await runTool(
      'search_scada_symbols',
      { query: 'bồn', limit: 1 },
      tools,
    )) as { symbols: { id: string }[]; more?: number };
    expect(found.symbols[0].id).toBe('template-water-tank');
    expect(found.more).toBeGreaterThan(0);
    const pipes = (await runTool(
      'search_scada_symbols',
      { query: 'ống nước' },
      tools,
    )) as { pipes?: { shapes: unknown[] } };
    expect(pipes.pipes?.shapes).toHaveLength(11);
  });

  it('adds flexible pipes sized by their shape and rejects unknown shapes', async () => {
    const { draft, tools } = workspace([], fakePrisma(TAGS));
    const { ids } = (await runTool(
      'add_widgets',
      {
        widgets: [
          {
            type: 'ICON',
            name: 'Ống 1',
            config: { iconSet: 'pipe', pipeShape: 'lrb', flowing: true },
          },
          {
            type: 'ICON',
            name: 'Ống 2',
            width: 400,
            config: { iconSet: 'pipe' },
          },
        ],
      },
      tools,
    )) as { ids: string[] };
    expect(draft.widget(ids[0]).position).toMatchObject({
      width: 160,
      height: 96,
    });
    expect(draft.widget(ids[1]).position).toMatchObject({
      width: 400,
      height: 32,
    });
    await expect(
      runTool(
        'add_widgets',
        {
          widgets: [
            {
              type: 'ICON',
              name: 'X',
              config: { iconSet: 'pipe', pipeShape: 'diagonal' },
            },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('lrtb');
    await expect(
      runTool(
        'update_widgets',
        { updates: [{ id: ids[0], config: { pipeShape: 'xx' } }] },
        tools,
      ),
    ).rejects.toThrow('pipeShape');
  });

  it('flags tables and charts that do not fit their card', () => {
    const card = (id: string, title: string) =>
      widget(id, title, 'PANEL', 0, 0, { config: { title } });
    const report = lintScreen(
      {
        screen: { name: 'Main' },
        widgets: [
          card('a', 'Cảnh báo đang hoạt động'),
          widget('a1', 'Bảng', 'DATA_TABLE', 0, 0, { parentWidgetId: 'a' }),
          card('e', 'Nhật ký sự kiện'),
          widget('e1', 'Bảng', 'TAG_TABLE', 0, 0, { parentWidgetId: 'e' }),
          card('t', 'Xu hướng lưu lượng'),
          widget('t1', 'Biểu đồ', 'CHART', 0, 0, { parentWidgetId: 't' }),
          widget('ok', 'Xu hướng', 'REALTIME_TREND', 0, 0, {
            parentWidgetId: 't',
          }),
        ],
      } as never,
      { width: 1920, height: 1080 },
    );
    const choices = report.issues.filter(
      (issue) => issue.rule === 'widget-choice',
    );
    expect(choices.map((issue) => issue.widgetIds[0])).toEqual([
      'a1',
      'e1',
      't1',
    ]);
    expect(choices[0].message).toContain('ALARM_INFO');
    expect(choices[1].message).toContain('ALARM_INFO');
    expect(choices[2].message).toContain('REALTIME_TREND');
  });

  it('flags 3D viewers left without a model or objects', () => {
    const report = lintScreen(
      {
        screen: { name: 'Main' },
        widgets: [
          widget('m1', 'Layout 3D', 'MODEL_3D', 0, 0, { config: {} }),
          widget('m2', 'Line', 'MODEL_3D', 0, 0, {
            config: { objects: [{ id: 'ly1' }] },
          }),
          widget('m3', 'Robot', 'MODEL_3D', 0, 0, {
            config: { modelUrl: '/uploads/robot.glb' },
          }),
        ],
      } as never,
      { width: 1920, height: 1080 },
    );
    const empty = report.issues.filter((issue) => issue.rule === 'empty-3d');
    expect(empty.map((issue) => issue.widgetIds[0])).toEqual(['m1']);
    expect(empty[0].message).toContain('layout_model_scene');
  });

  it('turns guessing and tag management off in chat, keeps explicit binding', async () => {
    const { draft, tools } = workspace([], fakePrisma(TAGS));
    tools.explicitTags = true;
    const chatTools = describeTools({ explicitTags: true });
    expect(chatTools).toContain('bind_tags');
    expect(chatTools).toContain('set_chart_series');
    expect(chatTools).not.toContain('auto_bind');
    expect(chatTools).not.toContain('create_tags');
    expect(describeTools()).toContain('auto_bind');
    await expect(runTool('auto_bind', {}, tools)).rejects.toThrow('đã tắt');
    await expect(
      runTool('rename_tags', { find: 'P101', replace: 'P1' }, tools),
    ).rejects.toThrow('đã tắt');
    await expect(
      runTool('search_tags', { query: 'P101' }, tools),
    ).resolves.toMatchObject({ total: 3 });
    const added = (await runTool(
      'add_equipment',
      { kind: 'pump', label: 'P101', x: 0, y: 0 },
      tools,
    )) as { ids: string[]; bound?: unknown };
    expect(added.bound).toBeUndefined();
    expect(added.ids.flatMap((id) => draft.widget(id).bindings ?? [])).toEqual(
      [],
    );
  });

  it('binds a tag the user names, never a guessed one', async () => {
    const { draft, tools } = workspace(
      [widget('t', 'Text A', 'TEXT')],
      fakePrisma(TAGS),
    );
    tools.explicitTags = true;
    await runTool(
      'bind_tags',
      { bindings: [{ widgetId: 'Text A', property: 'text', tag: 'p101_run' }] },
      tools,
    );
    // TEXT readings are stored as a text template (current style), not a legacy `text` binding.
    expect(draft.widget('t').bindings).toEqual([]);
    expect(draft.widget('t').config?.textTemplate).toMatchObject({
      variables: [{ tagId: P101_RUN }],
    });
    await expect(
      runTool(
        'bind_tags',
        { bindings: [{ widgetId: 't', property: 'text', tag: 'P101' }] },
        tools,
      ),
    ).rejects.toThrow('không có tag "P101"');
  });

  it('writes a value table for TEXT value rules, as a text template', async () => {
    const { draft, tools } = workspace(
      [widget('t', 'Status', 'TEXT')],
      fakePrisma(TAGS),
    );
    tools.explicitTags = true;
    await runTool(
      'bind_tags',
      {
        bindings: [
          {
            widgetId: 'Status',
            property: 'text',
            tag: 'p101_run',
            rules: [
              { op: '==', value: 1, result: 'AA' },
              { op: '==', value: 2, result: 'AB' },
            ],
            defaultResult: '--',
          },
        ],
      },
      tools,
    );
    expect(draft.widget('t').config?.textTemplate).toMatchObject({
      source: '{{value | map:"1":"AA":"2":"AB" | fallback:"--"}}',
      variables: [{ alias: 'value', tagId: P101_RUN }],
    });
    expect(draft.widget('t').bindings).toEqual([]);
  });

  it('refuses value rules other than == for TEXT', async () => {
    const { tools } = workspace([widget('t', 'Status', 'TEXT')], fakePrisma(TAGS));
    tools.explicitTags = true;
    await expect(
      runTool(
        'bind_tags',
        {
          bindings: [
            { widgetId: 'Status', property: 'text', tag: 'p101_run', rules: [{ op: '>', value: 1, result: 'X' }] },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('chỉ đổi giá trị bằng luật "=="');
  });

  it('gives a chart one series per named tag, with tag names in the legend', async () => {
    const { draft, tools } = workspace(
      [
        widget('pie', 'Pie', 'PIE_CHART'),
        widget('line', 'Line', 'REALTIME_TREND', 0, 0, {
          bindings: [{ property: 'value', tagId: P102_RUN }],
          config: { lines: [{ label: 'old' }] },
        }),
        widget('xy', 'XY', 'SCATTER_CHART'),
      ],
      fakePrisma(TAGS),
    );
    await runTool(
      'set_chart_series',
      {
        widgetId: 'pie',
        series: [
          { tag: 'P101_Run' },
          { tag: 'P102_Run' },
          { tag: 'TK01 Muc nuoc', name: 'Mức' },
        ],
      },
      tools,
    );
    const pie = draft.widget('pie');
    expect(
      (pie.config?.series as { id: string; name: string }[]).map((item) => [
        item.id,
        item.name,
      ]),
    ).toEqual([
      ['series_1', 'P101_Run'],
      ['series_2', 'P102_Run'],
      ['series_3', 'Mức'],
    ]);
    expect(pie.bindings?.map((item) => [item.property, item.tagId])).toEqual([
      ['series_1', P101_RUN],
      ['value', P101_RUN],
      ['series_2', P102_RUN],
      ['series_3', TANK_LEVEL],
    ]);

    await runTool(
      'set_chart_series',
      { widgetId: 'line', series: [{ tag: 'P101.TocDo' }] },
      tools,
    );
    // Old series bindings are replaced.
    expect(draft.widget('line').bindings?.map((item) => item.tagId)).toEqual([
      P101_SPEED,
      P101_SPEED,
    ]);

    await runTool(
      'set_chart_series',
      { widgetId: 'xy', series: [{ xTag: 'P101.TocDo', yTag: 'P102.TocDo' }] },
      tools,
    );
    expect(draft.widget('xy').bindings?.map((item) => item.property)).toEqual([
      'series_1_x',
      'series_1_y',
    ]);

    await expect(
      runTool(
        'set_chart_series',
        { widgetId: 'pie', series: [{ tag: 'P101_Run' }, { tag: 'nope' }] },
        tools,
      ),
    ).rejects.toThrow('Chưa đổi series nào');
    expect(pie.bindings).toHaveLength(4);
  });

  it('creates screens with valid names and links buttons to them', async () => {
    const { draft, tools } = workspace(
      [
        widget('a', 'Button A', 'BUTTON'),
        widget('b', 'Menu B', 'NAVIGATION_BUTTON'),
      ],
      fakePrisma(TAGS),
    );
    const created = (await runTool(
      'create_screen',
      { name: '2 Thống kê!' },
      tools,
    )) as { id: string; name: string; renamed?: string };
    expect(created.name).toBe('Screen_2_Thong_ke');
    expect(created.renamed).toBeDefined();
    await expect(
      runTool('create_screen', { name: 'main' }, tools),
    ).rejects.toThrow('Đã có màn hình');

    await runTool(
      'set_navigation',
      {
        links: [
          { widgetId: 'Button A', screen: 'Main' },
          { widgetId: 'b', screen: created.id },
        ],
      },
      tools,
    );
    expect(draft.widget('a').actions).toEqual([
      expect.objectContaining({
        event: 'CLICK',
        action: 'NAVIGATE_SCREEN',
        target: '00000000-0000-4000-8000-0000000000bb',
      }),
    ]);
    expect(draft.widget('b').config?.targetScreenId).toBe(created.id);

    // Relinking replaces the earlier navigation.
    await runTool(
      'set_navigation',
      { links: [{ widgetId: 'a', screen: 'Screen_2_Thong_ke' }] },
      tools,
    );
    expect(draft.widget('a').actions).toEqual([
      expect.objectContaining({ target: created.id }),
    ]);
    await expect(
      runTool(
        'set_navigation',
        { links: [{ widgetId: 'a', screen: 'X' }] },
        tools,
      ),
    ).rejects.toThrow('không có màn hình "X"');
    expect(draft.screenOperations).toEqual([
      {
        type: 'CREATE_SCREEN',
        screenId: created.id,
        name: 'Screen_2_Thong_ke',
      },
    ]);
    expect(draft.hasChanges()).toBe(true);
  });

  it('describes what each widget type is for when searching', async () => {
    const { tools } = workspace([], fakePrisma(TAGS));
    const found = (await runTool(
      'search_widget_types',
      { query: 'trend' },
      tools,
    )) as { type: string; use?: string }[];
    expect(found).toEqual([
      expect.objectContaining({
        type: 'REALTIME_TREND',
        use: 'live line trend of tags over time',
      }),
    ]);
  });

  it('resolves widget names, clamps limits and aliases tool names', async () => {
    const { draft, tools } = workspace(
      [
        widget('w1', 'Bơm 1', 'LED'),
        widget('w2', 'Trùng', 'LED'),
        widget('w3', 'Trùng', 'LED'),
      ],
      fakePrisma(TAGS),
    );
    await runTool('update_widgets', { updates: { id: 'bơm 1', x: 40 } }, tools);
    expect(draft.widget('w1').position?.x).toBe(40);
    await expect(
      runTool('update_widgets', { updates: [{ id: 'Trùng', x: 1 }] }, tools),
    ).rejects.toThrow('w2, w3');
    await expect(
      runTool('remove_widgets', { ids: ['Missing'] }, tools),
    ).rejects.toThrow('Widget not found: Missing');
    expect(await runTool('remove_widgets', { ids: ['Bơm 1'] }, tools)).toEqual({
      removed: ['w1'],
    });
    await expect(
      runTool('read_widgets', { limit: 500 }, tools),
    ).resolves.toHaveLength(2);
    await expect(
      runTool('search_widgets', { query: 'trung', limit: 1 }, tools),
    ).resolves.toHaveLength(1);
    await expect(
      runTool('add_widget', { widgets: [] }, tools),
    ).resolves.toEqual({ ids: [] });
    await expect(runTool('add_widgets', {}, tools)).rejects.toThrow(
      'Thiếu "widgets"',
    );
  });

  it('fixes CSS-like config keys of added and updated widgets', async () => {
    const { tools, draft } = workspace([], fakePrisma(TAGS));
    const added = (await runTool(
      'add_widgets',
      {
        widgets: [
          {
            type: 'PANEL',
            name: 'Card',
            x: 24,
            y: 24,
            config: { backgroundColor: '#fff', borderRadius: 12 },
          },
        ],
      },
      tools,
    )) as { ids: string[]; configKeysFixed: string[] };
    expect(added.configKeysFixed).toEqual([
      'backgroundColor→background',
      'borderRadius→radius',
    ]);
    const card = draft.widgets.find((widget) => widget.name === 'Card')!;
    expect(card.config).toEqual({ background: '#fff', radius: 12 });
    await expect(
      runTool(
        'update_widgets',
        { updates: [{ id: card.id, config: { fontWeight: 'bold' } }] },
        tools,
      ),
    ).resolves.toEqual({
      updated: 1,
      configKeysFixed: [
        'Ignored key fontWeight for PANEL; use inspect_widget_type for supported keys. Use titleFontWeight for the panel title.',
      ],
    });
    expect(card.config).toEqual({ background: '#fff', radius: 12 });
    await runTool(
      'update_widgets',
      { updates: [{ id: card.id, config: { titleFontWeight: 700 } }] },
      tools,
    );
    expect(card.config).toMatchObject({ titleFontWeight: 700 });
  });

  it('suggests the closest tags when no tag matches every word', async () => {
    const { tools } = workspace([], fakePrisma(TAGS));
    const result = (await runTool(
      'search_tags',
      { query: 'P101 nhiệt độ' },
      tools,
    )) as { total: number; closest: { name: string }[] };
    expect(result.total).toBe(0);
    expect(result.closest.map((item) => item.name)).toEqual(
      expect.arrayContaining(['P101_Run', 'P101.TocDo']),
    );
  });

  it('explains unknown tools and bad arguments', async () => {
    const { tools } = workspace([], fakePrisma(TAGS));
    await expect(runTool('nope', {}, tools)).rejects.toThrow(
      'Không có công cụ',
    );
    await expect(runTool('final', {}, tools)).rejects.toThrow(
      'là action, không phải công cụ',
    );
    await expect(runTool('arrange', { mode: 'row' }, tools)).rejects.toThrow(
      'chưa chọn widget',
    );
    await expect(
      runTool('match_tags', { roles: ['speed', 'bad'] }, tools),
    ).rejects.toThrow('bad');
  });
});

describe('layers and auto layout', () => {
  it('puts the content of an equipment card inside its panel', async () => {
    const { draft, tools } = workspace([], fakePrisma(TAGS));
    const { ids } = (await runTool(
      'add_equipment',
      { kind: 'tank', label: 'TK01', x: 24, y: 24, autoBind: false },
      tools,
    )) as { ids: string[] };
    const [panel, ...content] = ids.map((id) => draft.widget(id));
    expect(panel.type).toBe('PANEL');
    expect(panel.parentWidgetId ?? null).toBeNull();
    expect(content.map((item) => item.parentWidgetId)).toEqual(
      content.map(() => panel.id),
    );
  });

  it('builds a tree in one call and lays out auto layout children', async () => {
    const { draft, tools } = workspace([], fakePrisma(TAGS));
    const result = (await runTool(
      'add_widgets',
      {
        widgets: [
          {
            ref: 'card',
            type: 'PANEL',
            name: 'Thẻ P-101',
            x: 24,
            y: 24,
            width: 300,
            height: 200,
            autoLayout: {
              mode: 'flex',
              direction: 'column',
              gap: 8,
              padding: 16,
            },
          },
          {
            type: 'TEXT',
            name: 'Tiêu đề',
            parentWidgetId: 'card',
            height: 40,
            layoutItem: { width: 'fill' },
          },
          {
            type: 'TEXT',
            name: 'Tốc độ',
            parentWidgetId: 'card',
            height: 64,
            layoutItem: { width: 'fill' },
          },
        ],
      },
      tools,
    )) as { ids: string[]; refs: Record<string, string> };
    const [card, title, speed] = result.ids.map((id) => draft.widget(id));
    expect(result.refs).toEqual({ card: card.id });
    expect(card.config?.autoLayout).toMatchObject({ mode: 'flex' });
    expect([title.parentWidgetId, speed.parentWidgetId]).toEqual([
      card.id,
      card.id,
    ]);
    expect(title.position).toMatchObject({
      x: 40,
      y: 40,
      width: 268,
      height: 40,
    });
    expect(speed.position).toMatchObject({
      x: 40,
      y: 88,
      width: 268,
      height: 64,
    });
  });

  it('lays out grid children again when the container is resized', async () => {
    const { draft, tools } = workspace([], fakePrisma(TAGS));
    const { ids } = (await runTool(
      'add_widgets',
      {
        widgets: [
          {
            ref: 'kpi',
            type: 'PANEL',
            name: 'KPI',
            x: 0,
            y: 0,
            width: 416,
            height: 100,
            config: {
              autoLayout: { mode: 'grid', columns: ['1fr', '1fr'], gap: 16 },
            },
          },
          { type: 'TEXT', name: 'A', parentWidgetId: 'kpi' },
          { type: 'TEXT', name: 'B', parentWidgetId: 'kpi' },
        ],
      },
      tools,
    )) as { ids: string[] };
    const [, a, b] = ids.map((id) => draft.widget(id));
    expect(a.position).toMatchObject({ x: 0, width: 200 });
    expect(b.position).toMatchObject({ x: 216, width: 200 });
    await runTool(
      'update_widgets',
      { updates: [{ id: ids[0], width: 816 }] },
      tools,
    );
    expect(b.position).toMatchObject({ x: 416, width: 400 });
  });

  it('rejects parents that cannot hold children and parent cycles', async () => {
    const { draft, tools } = workspace(
      [
        widget('t1', 'Nhãn', 'TEXT'),
        widget('p1', 'Khu bơm', 'PANEL'),
        widget('p2', 'Thẻ P-101', 'PANEL', 0, 0, { parentWidgetId: 'p1' }),
      ],
      fakePrisma(TAGS),
    );
    await expect(
      runTool(
        'add_widgets',
        { widgets: [{ type: 'TEXT', name: 'X', parentWidgetId: 't1' }] },
        tools,
      ),
    ).rejects.toThrow('không chứa được widget con');
    await expect(
      runTool(
        'update_widgets',
        { updates: [{ id: 'p1', parentWidgetId: 'p2' }] },
        tools,
      ),
    ).rejects.toThrow('không thể nằm trong chính nó');
    await expect(
      runTool(
        'add_widgets',
        {
          widgets: [
            { type: 'PANEL', name: 'Y', autoLayout: { mode: 'table' } },
          ],
        },
        tools,
      ),
    ).rejects.toThrow('autoLayout');
    await runTool(
      'update_widgets',
      { updates: [{ id: 't1', parentWidgetId: 'p2' }] },
      tools,
    );
    expect(draft.widget('t1').parentWidgetId).toBe('p2');
    await runTool(
      'update_widgets',
      { updates: [{ id: 't1', parentWidgetId: null }] },
      tools,
    );
    expect(draft.widget('t1').parentWidgetId).toBeNull();
  });

  it('moves the children of a cloned card with it', async () => {
    const { draft, tools } = workspace(
      [
        widget('c1', 'P101 card', 'PANEL', 10, 10, {
          position: { x: 10, y: 10, width: 200, height: 140, zIndex: 0 },
        }),
        widget('v1', 'P101 speed', 'NUMERIC_VALUE', 26, 58, {
          parentWidgetId: 'c1',
        }),
      ],
      fakePrisma(TAGS),
      ['c1', 'v1'],
    );
    const { ids } = (await runTool(
      'clone_and_remap',
      { from: 'P101', to: 'P102', dx: 300 },
      tools,
    )) as { ids: string[] };
    const [card, speed] = ids.map((id) => draft.widget(id));
    expect(speed.parentWidgetId).toBe(card.id);
    expect(card.position).toMatchObject({ x: 310, y: 10 });
    expect(speed.position).toMatchObject({ x: 326, y: 58 });
  });

  it('copies the header of another screen with its children and navigation', async () => {
    const row = (
      id: string,
      name: string,
      type: string,
      extra: object = {},
    ) => ({
      id,
      name,
      type,
      parentWidgetId: null,
      x: 0,
      y: 0,
      width: 1280,
      height: 64,
      rotation: 0,
      zIndex: 0,
      visible: true,
      locked: false,
      config: {},
      bindings: [],
      actions: [],
      ...extra,
    });
    const { draft, tools } = workspace(
      [widget('w1', 'Machine card', 'PANEL', 300, 100)],
      fakePrisma(
        TAGS,
        [],
        [
          row('h1', 'App header', 'PANEL'),
          row('h2', 'Title', 'TEXT', {
            parentWidgetId: 'h1',
            bindings: [
              {
                id: 'b1',
                tagId: TANK_LEVEL,
                property: 'text',
                bindingType: 'READ',
                config: {},
              },
            ],
          }),
          row('n1', 'Go machines', 'BUTTON', {
            parentWidgetId: 'h1',
            actions: [
              {
                id: 'a1',
                event: 'CLICK',
                action: 'NAVIGATE_SCREEN',
                target: SCREEN_ID,
                config: {},
                sortOrder: 0,
              },
            ],
          }),
          row('c1', 'Body chart', 'REALTIME_TREND', { y: 100 }),
        ],
      ),
    );
    const summary = (await runTool(
      'get_screen_widgets',
      { screen: 'Home' },
      tools,
    )) as { widgetCount: number };
    expect(summary.widgetCount).toBe(4);
    const result = (await runTool(
      'copy_from_screen',
      { screen: 'Home', ids: ['App header'] },
      tools,
    )) as { copied: number; ids: string[] };
    expect(result.copied).toBe(3);
    const [header, title, button] = result.ids.map((id) => draft.widget(id));
    expect(header.id).not.toBe('h1');
    expect(title.parentWidgetId).toBe(header.id);
    expect(button.parentWidgetId).toBe(header.id);
    expect(title.bindings?.[0]).toMatchObject({
      tagId: TANK_LEVEL,
      id: undefined,
    });
    expect(button.actions?.[0]).toMatchObject({
      action: 'NAVIGATE_SCREEN',
      target: SCREEN_ID,
    });
    expect(header.position?.zIndex).toBeGreaterThan(0);
    await expect(
      runTool('copy_from_screen', { screen: 'Main' }, tools),
    ).rejects.toThrow('màn hình đang mở');
  });
});

describe('design operations', () => {
  const base = {
    screen: { name: 'Main' },
    widgets: [widget('w1', 'Keep', 'TEXT')],
  } as unknown as Parameters<typeof applyDesignOperations>[0];
  const removeMissing = [
    { type: 'REMOVE_WIDGET' as const, widgetId: 'gone' },
    { type: 'REMOVE_WIDGET' as const, widgetId: 'w1' },
  ];

  it('rejects removing a widget that does not exist', () => {
    expect(() => applyDesignOperations(base, removeMissing)).toThrow(
      'Widget not found: gone',
    );
  });

  it('skips removing a widget that is already gone when asked', () => {
    const next = applyDesignOperations(base, removeMissing, {
      ignoreMissingRemovals: true,
    });
    expect(next.widgets).toEqual([]);
    expect(base.widgets).toHaveLength(1);
  });

  it('still rejects updating a widget that is gone', () => {
    expect(() =>
      applyDesignOperations(
        base,
        [
          {
            type: 'UPDATE_WIDGET' as const,
            widgetId: 'gone',
            widget: { name: 'X' },
          },
        ] as never,
        { ignoreMissingRemovals: true },
      ),
    ).toThrow('Widget not found: gone');
  });
});
