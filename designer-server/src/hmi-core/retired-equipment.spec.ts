import { builtinComponent } from './builtins';
import {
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
    expect(RETIRED_BASIC_TYPES).toHaveLength(11);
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
});
