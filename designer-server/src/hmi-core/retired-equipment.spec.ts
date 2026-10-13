import { builtinComponent } from './builtins';
import {
  migrateRetiredEquipment,
  migrateEquipmentDocument,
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
