import { builtinComponent } from './builtins';
import {
  migrateLegacyScadaSymbol,
  migrateLegacySvgPipe,
  migrateRetiredEquipment,
  migrateEquipmentDocument,
  RETIRED_BASIC_TYPES,
  RETIRED_EQUIPMENT_TYPES,
} from './retired-equipment';

describe('retired equipment migration', () => {
  it.each(RETIRED_EQUIPMENT_TYPES)(
    'converts %s and preserves bindings, actions and geometry',
    (type) => {
      const source = {
        id: 'w1',
        type,
        x: 12,
        y: 24,
        width: 150,
        height: 240,
        config: { label: 'A', access: { allowedRoleIds: ['r1'] } },
        bindings: [
          {
            property: 'value',
            tagId: 't1',
            config: { multiplier: 2, offset: 4 },
          },
        ],
        actions: [{ event: 'CLICK', action: 'WRITE_TAG', target: 't2' }],
      };
      const converted = migrateRetiredEquipment(source);
      expect(converted.type).toBe('ICON');
      expect(
        builtinComponent({ id: `builtin:legacy.${type}`, version: 1 }),
      ).toBeUndefined();
      expect(converted).toMatchObject({ ...source, type: 'ICON' });
      expect(converted.bindings).toBe(source.bindings);
      expect(converted.actions).toBe(source.actions);
      expect(migrateRetiredEquipment(converted)).toBe(converted);
      expect(JSON.parse(JSON.stringify(converted)).config).toEqual(
        converted.config,
      );
      expect(source.type).toBe(type);
    },
  );
  it('upgrades saved component references without mutating an immutable source', () => {
    const node = {
      id: 'n1',
      type: 'component',
      component: { id: 'builtin:legacy.TANK', version: 1 },
      props: { min: 10, max: 200, label: 'LT201' },
      bindings: { value: { tagId: 't1', transform: { offset: 5 } } },
      meta: { legacyType: 'TANK' },
    };
    const source = { nodes: { n1: node }, revision: 4 };
    const next = migrateEquipmentDocument(source);
    expect(next.nodes.n1.component).toEqual({
      id: 'builtin:legacy.ICON',
      version: 1,
    });
    expect(next.nodes.n1.props).toMatchObject({
      ...node.props,
      iconSet: 'scada',
      iconLevelProperty: 'value',
    });
    expect(next.nodes.n1.bindings).toBe(node.bindings);
    expect(source.nodes.n1.component.id).toBe('builtin:legacy.TANK');
    expect(next.revision).toBe(4);
    expect(migrateEquipmentDocument(next)).toBe(next);
  });
  it.each([
    ['IMAGE_CHANGER', 'IMAGE', {}],
    ['TEXT_INPUT', 'INPUT', { inputType: 'text' }],
    ['NUMERIC_INPUT', 'INPUT', { inputType: 'number' }],
    ['RADIO_GROUP', 'SELECT', {}],
    ['CHECKBOX_GROUP', 'NUMERIC_VALUE', { format: 'text' }],
    [
      'LED',
      'ICON',
      {
        iconSet: 'lucide',
        iconStatusEnabled: true,
        iconStatusProperty: 'value',
        runningColor: '#0f0',
        stoppedColor: '#475569',
      },
    ],
    ['INDICATOR', 'ICON', { icon: 'circle-dot', iconShowStatus: false }],
    ['GAUGE', 'ICON', { iconSet: 'gauge', gaugeLabel: 'PT-01', max: 10 }],
    ['LINEAR_GAUGE', 'PROGRESS_BAR', { unit: '', showValue: true }],
    ['DURATION_DISPLAY', 'NUMERIC_VALUE', { format: 'duration' }],
    ['QUALITY_DISPLAY', 'NUMERIC_VALUE', { format: 'number' }],
  ] as const)('folds %s into %s', (type, target, config) => {
    const bindings = [{ property: 'value', tagId: 't1' }];
    const source = {
      id: 'w1',
      type,
      config: { label: 'PT-01', colorOn: '#0f0', max: 10, value: 3 },
      bindings,
      definition: { type },
    };
    const converted = migrateRetiredEquipment(source);
    expect(converted).toMatchObject({ id: 'w1', type: target, config });
    expect(converted.config).toMatchObject({ label: 'PT-01', value: 3 });
    expect(converted.bindings).toBe(bindings);
    expect(converted).not.toHaveProperty('definition');
    expect(migrateRetiredEquipment(converted)).toBe(converted);
    expect(
      builtinComponent({ id: `builtin:legacy.${type}`, version: 1 }),
    ).toBeUndefined();
    expect(
      builtinComponent({ id: `builtin:legacy.${target}`, version: 1 }),
    ).toBeDefined();
  });
  it('covers every retired basic type', () => {
    expect(RETIRED_BASIC_TYPES).toHaveLength(12);
    expect(
      migrateRetiredEquipment({
        type: 'OPC_UA_DASHBOARD',
        config: { title: 'Live' },
      }),
    ).toMatchObject({
      type: 'TAG_TABLE',
      config: { title: 'Live', rowSource: 'tags', pageSize: 20 },
    });
  });
  it('points component references of basic types at the kept type', () => {
    const next = migrateEquipmentDocument({
      nodes: {
        n1: {
          component: { id: 'builtin:legacy.NUMERIC_INPUT', version: 1 },
          props: { min: 0 },
          meta: { legacyType: 'NUMERIC_INPUT' },
        },
      },
    });
    expect(next.nodes.n1).toMatchObject({
      component: { id: 'builtin:legacy.INPUT', version: 1 },
      props: { min: 0, inputType: 'number' },
      meta: { legacyType: 'INPUT' },
    });
  });
  it('leaves user config and action payloads verbatim', () => {
    const payload = { type: 'PUMP', config: { custom: true } };
    const source = {
      config: payload,
      actions: [{ config: payload }],
      nodes: {},
    };
    expect(migrateEquipmentDocument(source)).toBe(source);
  });
  it.each([
    ['rect', 'template-raw-water-basin'],
    ['cylinder', 'template-water-tank'],
  ])('turns a %s TANK into %s', (shape, symbol) => {
    const converted = migrateRetiredEquipment({
      type: 'TANK',
      config: { shape },
    });
    expect(converted.config).toMatchObject({ iconSet: 'scada', symbol });
  });
  it.each([
    ['centrifugal-pump', 'template-motor-pump'],
    ['left-motor-pump', 'template-motor-pump'],
    ['pid-compressor1', 'template-motor-pump'],
    ['pid-pipi3', 'template-motor-pump'],
    ['pid-misc5', 'template-motor-pump'],
    ['pid-motor', 'template-motor'],
    ['electrical-engine-hp', 'template-motor'],
    ['rotor-hp', 'template-motor'],
    ['horizontal-ball-valve', 'template-valve'],
    ['blowout-preventer-hp', 'template-valve'],
    ['waterstop-hp', 'template-valve'],
    ['pool', 'template-raw-water-basin'],
    ['pool-hp', 'template-raw-water-basin'],
    ['cylindrical-tank', 'template-water-tank'],
    ['oil-separator-hp', 'template-water-tank'],
  ])('maps the legacy symbol %s to %s', (old, symbol) => {
    const bindings = [{ property: 'running', tagId: 't1' }];
    const actions = [{ event: 'CLICK', action: 'WRITE_TAG' }];
    const source = {
      id: 'w1',
      type: 'ICON',
      x: 4,
      width: 120,
      config: {
        iconSet: 'scada',
        symbol: old,
        label: 'P1',
        scadaResizeMode: 'smart',
        pipeThickness: 10,
        pipeCapSize: 4,
        pipeOutlineWidth: 1,
        scadaColorPrimary: '#f00',
      },
      bindings,
      actions,
    };
    const converted = migrateLegacyScadaSymbol(source);
    expect(converted).toMatchObject({ id: 'w1', x: 4, width: 120 });
    expect(converted.config).toEqual({
      iconSet: 'scada',
      symbol,
      label: 'P1',
      scadaColorPrimary: '#f00',
    });
    expect(converted.bindings).toBe(bindings);
    expect(converted.actions).toBe(actions);
    expect(migrateRetiredEquipment(source)).toEqual(converted);
    expect(migrateLegacyScadaSymbol(converted)).toBe(converted);
    expect(source.config.symbol).toBe(old);
  });
  it.each([
    ['cross-pipe', 'lrtb'],
    ['bottom-tee-pipe', 'lrb'],
    ['top-tee-pipe', 'lrt'],
    ['left-tee-pipe', 'tbl'],
    ['right-tee-pipe', 'tbr'],
    ['bottom-right-elbow-pipe', 'rb'],
    ['left-bottom-elbow-pipe', 'lb'],
    ['left-top-elbow-pipe', 'lt'],
    ['top-right-elbow-pipe', 'rt'],
    ['vertical-drain-pipe', 'tb'],
    ['extra-long-vertical-pipe', 'tb'],
    ['horizontal-pipe', 'lr'],
    ['flange-connector-hp', 'lr'],
  ])('turns the legacy pipe %s into a flexible %s pipe', (old, pipeShape) => {
    const converted = migrateLegacyScadaSymbol({
      type: 'ICON',
      config: {
        iconSet: 'scada',
        symbol: old,
        pipeThickness: 10,
        scadaColorPrimary: '#f00',
        scadaColorStatus: '#0f0',
      },
    });
    expect(converted.config).toEqual({ iconSet: 'pipe', pipeShape });
  });
  it('turns legacy meters and scales into gauges', () => {
    for (const old of ['bottom-flow-meter', 'pid-scale1'])
      expect(
        migrateLegacyScadaSymbol({
          type: 'ICON',
          config: { iconSet: 'scada', symbol: old, unit: 'bar' },
        }).config,
      ).toEqual({ iconSet: 'gauge', gaugeStyle: 'classic', unit: 'bar' });
  });
  it('keeps template symbols, unknown ids and other icon sets', () => {
    for (const config of [
      { iconSet: 'scada', symbol: 'template-valve', scadaResizeMode: 'smart' },
      { iconSet: 'scada', symbol: 'pid-webcam' },
      { iconSet: 'lucide', icon: 'pump' },
      { iconSet: 'pipe', pipeShape: 'lr' },
    ]) {
      const widget = { type: 'ICON', config };
      expect(migrateLegacyScadaSymbol(widget)).toBe(widget);
    }
    const text = { type: 'TEXT', config: { iconSet: 'scada', symbol: 'pump' } };
    expect(migrateLegacyScadaSymbol(text)).toBe(text);
  });
  it('migrates legacy symbols inside saved documents', () => {
    const source = {
      widgets: [
        {
          id: 'w1',
          type: 'ICON',
          config: { iconSet: 'scada', symbol: 'horizontal-pipe' },
        },
      ],
    };
    const next = migrateEquipmentDocument(source);
    expect(next.widgets[0].config).toEqual({
      iconSet: 'pipe',
      pipeShape: 'lr',
    });
    expect(source.widgets[0].config.symbol).toBe('horizontal-pipe');
    expect(migrateEquipmentDocument(next)).toBe(next);
  });

  it('turns a retired PIPE and a pipe saved as SVG code into a flexible pipe', () => {
    const pipe = migrateRetiredEquipment({
      type: 'PIPE',
      config: { direction: 'vertical', color: '#111111', flowColor: '#00ff00' },
    });
    expect(pipe.config).toMatchObject({
      iconSet: 'pipe',
      pipeShape: 'tb',
      pipeColor: '#111111',
      flowColor: '#00ff00',
    });
    const saved = {
      type: 'ICON',
      config: {
        iconSet: 'svg',
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 12" preserveAspectRatio="none"><rect x="0" y="1" width="100" height="10" rx="2" fill="currentColor"/></svg>',
        iconStatusEnabled: true,
        iconStatusProperty: 'flowing',
        runningColor: '#38bdf8',
        stoppedColor: '#94a3b8',
        flowing: true,
      },
    };
    expect(migrateRetiredEquipment(saved).config).toEqual({
      iconSet: 'pipe',
      pipeShape: 'lr',
      pipeColor: '#94a3b8',
      flowColor: '#38bdf8',
      flowing: true,
    });
    const custom = { type: 'ICON', config: { iconSet: 'svg', svg: '<svg/>' } };
    expect(migrateLegacySvgPipe(custom)).toBe(custom);
  });
});
