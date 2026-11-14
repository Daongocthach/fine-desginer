import {
  collectReferences,
  convertLegacyScreen,
  convertLegacySymbol,
  createResolver,
  validateDocument,
  type LegacyWidget,
} from './index';

const TAG = '22222222-2222-4222-8222-222222222222';
const SCREEN = '33333333-3333-4333-8333-333333333333';

/** Fixture shaped like rows from the previous widgets/widget_bindings/widget_actions tables. */
const fixture: LegacyWidget[] = [
  {
    id: 'aaaaaaaa-0000-4000-8000-000000000001',
    type: 'PANEL',
    name: 'Area',
    x: 100,
    y: 100,
    width: 400,
    height: 300,
    zIndex: 1,
    config: { background: '#111827', radius: 8, title: 'Area 1' },
  },
  {
    id: 'aaaaaaaa-0000-4000-8000-000000000002',
    type: 'PUMP',
    name: 'Pump 1',
    parentWidgetId: 'aaaaaaaa-0000-4000-8000-000000000001',
    x: 150,
    y: 160,
    width: 80,
    height: 80,
    rotation: 90,
    zIndex: 3,
    config: { label: 'P1' },
    bindings: [
      {
        id: 'b1',
        tagId: TAG,
        property: 'state',
        bindingType: 'READ',
        config: { rules: [{ op: '==', value: 1, result: 'running' }] },
      },
    ],
    actions: [
      {
        id: 'cccccccc-0000-4000-8000-000000000001',
        event: 'CLICK',
        action: 'WRITE_TAG',
        target: TAG,
        config: { mode: 'toggle' },
      },
    ],
  },
  {
    id: 'aaaaaaaa-0000-4000-8000-000000000003',
    type: 'TEXT',
    name: 'Label',
    parentWidgetId: 'aaaaaaaa-0000-4000-8000-000000000001',
    x: 120,
    y: 110,
    width: 100,
    height: 20,
    zIndex: 2,
    config: { text: 'Hello' },
  },
  {
    id: 'aaaaaaaa-0000-4000-8000-000000000004',
    type: 'HTML',
    name: 'Custom',
    x: 0,
    y: 0,
    width: 50,
    height: 50,
    zIndex: 0,
    config: { htmlAssetId: 'x' },
  },
  {
    id: 'aaaaaaaa-0000-4000-8000-000000000005',
    type: 'MYSTERY',
    x: 10,
    y: 10,
    width: 10,
    height: 10,
    zIndex: 0,
    config: { foo: 1 },
  },
  {
    id: 'aaaaaaaa-0000-4000-8000-000000000006',
    type: 'TEXT',
    parentWidgetId: 'ffffffff-0000-4000-8000-000000000000',
    x: 5,
    y: 5,
    width: 10,
    height: 10,
    config: {},
  },
  {
    id: 'aaaaaaaa-0000-4000-8000-000000000007',
    type: 'PANEL',
    name: 'Nested panel',
    parentWidgetId: 'aaaaaaaa-0000-4000-8000-000000000001',
    x: 300,
    y: 300,
    width: 200,
    height: 100,
    zIndex: 9,
    visible: false,
    config: { backdropColor: 'rgba(0,0,0,0.5)' },
    actions: [{ event: 'CLICK', action: 'FLY_TO_MOON' }],
  },
];

describe('convertLegacyScreen', () => {
  const { document, report } = convertLegacyScreen(
    { id: SCREEN, width: 1280, height: 720, background: '#000' },
    fixture,
  );
  const nodes = document.nodes;

  it('produces a valid document', () => {
    const errors = validateDocument(document, {
      resolver: createResolver(),
    }).filter((issue) => issue.severity === 'error');
    expect(errors).toEqual([]);
    expect(document.screen).toEqual({
      width: 1280,
      height: 720,
      background: '#000',
    });
  });

  it('keeps ids, relative geometry, rotation and stacking order', () => {
    const area = nodes['aaaaaaaa-0000-4000-8000-000000000001'];
    expect(area.type).toBe('container');
    expect(area.style).toMatchObject({
      background: '#111827',
      borderRadius: 8,
    });
    // zIndex 2 (Label) is painted before zIndex 3 (Pump).
    expect(area.children).toEqual([
      'aaaaaaaa-0000-4000-8000-000000000003',
      'aaaaaaaa-0000-4000-8000-000000000002',
      'aaaaaaaa-0000-4000-8000-000000000007',
    ]);
    expect(nodes['aaaaaaaa-0000-4000-8000-000000000002'].placement).toEqual({
      kind: 'free',
      x: 50,
      y: 60,
      rotation: 90,
    });
  });

  it('keeps bindings, actions and config', () => {
    const pumpNode = nodes['aaaaaaaa-0000-4000-8000-000000000002'];
    expect(pumpNode.component).toEqual({
      id: 'builtin:legacy.ICON',
      version: 1,
    });
    expect(pumpNode.props).toMatchObject({
      label: 'P1',
      iconSet: 'lucide',
      iconStatusEnabled: true,
      icon: 'rotate-cw',
    });
    expect(pumpNode.bindings?.state).toEqual({
      tagId: TAG,
      mode: 'read',
      transform: { rules: [{ op: '==', value: 1, result: 'running' }] },
    });
    expect(pumpNode.actions).toEqual([
      {
        id: 'cccccccc-0000-4000-8000-000000000001',
        event: 'click',
        type: 'writeTag',
        target: TAG,
        config: { mode: 'toggle' },
      },
    ]);
    expect(report.bindings).toBe(1);
  });

  it('reports custom code, unknown types, orphans and unmapped actions without dropping data', () => {
    expect(report.customCodeWidgets).toEqual([
      'aaaaaaaa-0000-4000-8000-000000000004',
    ]);
    expect(report.unknownTypes).toEqual(['MYSTERY']);
    expect(nodes['aaaaaaaa-0000-4000-8000-000000000005'].props).toEqual({
      foo: 1,
    });
    expect(report.warnings.map((warning) => warning.code)).toEqual(
      expect.arrayContaining([
        'CUSTOM_CODE',
        'UNKNOWN_TYPE',
        'ORPHAN',
        'ACTION_KEPT_IN_META',
        'PANEL_TITLE',
      ]),
    );
    const popup = nodes['aaaaaaaa-0000-4000-8000-000000000007'];
    expect(popup.variant).toBeUndefined();
    expect(nodes['aaaaaaaa-0000-4000-8000-000000000001'].children).toContain(popup.id);
    expect(popup.meta?.legacyActions).toEqual([
      { event: 'CLICK', action: 'FLY_TO_MOON' },
    ]);
    expect(report.nodes).toBe(fixture.length + 1);
  });
});

describe('MODEL_3D part clicks', () => {
  it('keep their actions and make the tags they write writable', () => {
    const widgets: LegacyWidget[] = [
      {
        id: 'cccccccc-0000-4000-8000-000000000001',
        type: 'MODEL_3D',
        x: 0,
        y: 0,
        width: 400,
        height: 300,
        config: { modelUrl: '/uploads/line.glb' },
        actions: [
          {
            event: 'PART_CLICK',
            action: 'WRITE_TAG',
            target: TAG,
            config: { partKey: '0/1', mode: 'set', value: 1 },
          },
        ],
      },
    ];
    const { document } = convertLegacyScreen(
      { id: SCREEN, width: 800, height: 600 },
      widgets,
    );
    expect(collectReferences(document.nodes).writableTagIds).toContain(TAG);
  });
});

describe('RADIO and CHECKBOX_GROUP widgets', () => {
  it('convert as known legacy input widgets', () => {
    const widgets: LegacyWidget[] = [
      {
        id: 'bbbbbbbb-0000-4000-8000-000000000001',
        type: 'RADIO',
        x: 0,
        y: 0,
        width: 160,
        height: 40,
        config: { label: 'Option', value: false },
      },
      {
        id: 'bbbbbbbb-0000-4000-8000-000000000002',
        type: 'CHECKBOX_GROUP',
        x: 0,
        y: 50,
        width: 260,
        height: 48,
        config: { value: [], options: [{ label: 'A', value: 'a' }] },
      },
    ];
    const { document, report } = convertLegacyScreen(
      { id: SCREEN, width: 400, height: 200 },
      widgets,
    );
    expect(report.unknownTypes).toEqual([]);
    expect(report.warnings.map((warning) => warning.code)).not.toContain(
      'UNKNOWN_TYPE',
    );
    expect(
      document.nodes['bbbbbbbb-0000-4000-8000-000000000001'].component,
    ).toEqual({ id: 'builtin:legacy.RADIO', version: 1 });
    expect(
      document.nodes['bbbbbbbb-0000-4000-8000-000000000002'].component,
    ).toEqual({ id: 'builtin:legacy.NUMERIC_VALUE', version: 1 });
    const errors = validateDocument(document, {
      resolver: createResolver(),
    }).filter((issue) => issue.severity === 'error');
    expect(errors).toEqual([]);
  });
});

describe('convertLegacySymbol', () => {
  it('builds a composite source without bindings', () => {
    const source = convertLegacySymbol(
      {
        width: 100,
        height: 50,
        widgets: [{ ...fixture[1], parentWidgetId: null, x: 0, y: 0 }],
      },
      'Pump symbol',
    );
    expect(source.kind).toBe('composite');
    expect(
      Object.values(source.nodes).every(
        (node) => !node.bindings && !node.actions,
      ),
    ).toBe(true);
  });
});

describe('status table cell bindings', () => {
  it('keeps one binding per table cell as a valid document binding', () => {
    const table: LegacyWidget = {
      id: 'aaaaaaaa-0000-4000-8000-000000000010',
      type: 'TAG_TABLE',
      name: 'Table',
      x: 0,
      y: 0,
      width: 400,
      height: 200,
      zIndex: 0,
      config: {
        columns: [
          { id: 'c1', label: 'Thiết bị', kind: 'text' },
          { id: 'v1', label: 'Nhiệt độ', kind: 'value' },
        ],
        rows: [{ id: 'r1', cells: { c1: { text: 'Lò 1' } } }],
      },
      bindings: [
        {
          tagId: TAG,
          property: 'cell_r1_v1',
          bindingType: 'READ',
          config: { format: '{value} °C' },
        },
      ],
    };
    const { document } = convertLegacyScreen(
      { id: SCREEN, width: 800, height: 600 },
      [table],
    );
    const errors = validateDocument(document, {
      resolver: createResolver(),
    }).filter((issue) => issue.severity === 'error');
    expect(errors).toEqual([]);
    const node = document.nodes[table.id];
    expect(node.bindings?.cell_r1_v1).toEqual({
      tagId: TAG,
      mode: 'read',
      transform: { format: '{value} °C' },
    });
    expect(node.meta?.legacyBindings).toBeUndefined();
  });

  it('keeps MODEL_3D part bindings with their rules, so releases read their tags', () => {
    const model: LegacyWidget = {
      id: 'aaaaaaaa-0000-4000-8000-000000000020',
      type: 'MODEL_3D',
      name: 'Line',
      x: 0,
      y: 0,
      width: 480,
      height: 360,
      config: { modelUrl: '/uploads/projects/p/assets/a.glb' },
      bindings: [
        {
          tagId: TAG,
          property: 'part_0_2_color',
          bindingType: 'READ',
          config: {
            rules: [{ op: '==', value: 1, result: '#16a34a' }],
            defaultResult: '#94a3b8',
          },
        },
        {
          tagId: TAG,
          property: 'part_0_2_spin',
          bindingType: 'READ',
          config: { scale: 6 },
        },
      ],
    };
    const { document } = convertLegacyScreen(
      { id: SCREEN, width: 800, height: 600 },
      [model],
    );
    const errors = validateDocument(document, {
      resolver: createResolver(),
    }).filter((issue) => issue.severity === 'error');
    expect(errors).toEqual([]);
    const node = document.nodes[model.id];
    expect(node.bindings?.part_0_2_color).toEqual({
      tagId: TAG,
      mode: 'read',
      transform: {
        rules: [{ op: '==', value: 1, result: '#16a34a' }],
        defaultResult: '#94a3b8',
      },
    });
    expect(node.bindings?.part_0_2_spin?.transform).toEqual({ scale: 6 });
    expect(node.meta?.legacyBindings).toBeUndefined();
    expect(collectReferences(document.nodes).tagIds).toEqual([TAG]);
  });
});
