import { randomUUID } from 'node:crypto';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import type { TagRole } from './tag-roles';

/**
 * Equipment cards built from native catalog widgets: a panel with the
 * equipment symbol and its values. Each slot says which tag role feeds which
 * bindable property, so a card can be bound automatically.
 */

export type EquipmentKind = 'pump' | 'motor' | 'valve' | 'tank' | 'sensor';

export interface TemplateSlot {
  role: TagRole;
  /** Index into the template widgets. */
  widget: number;
  property: string;
  /** Unit written into the widget config when the bound tag has none. */
  unit?: string;
}

export interface EquipmentTemplate {
  kind: EquipmentKind;
  name: string;
  description: string;
  size: { width: number; height: number };
  roles: TagRole[];
}

export const EQUIPMENT_TEMPLATES: Record<EquipmentKind, EquipmentTemplate> = {
  pump: {
    kind: 'pump',
    name: 'Thẻ bơm',
    description: 'Ký hiệu bơm (chạy/lỗi), tốc độ và dòng điện.',
    size: { width: 296, height: 208 },
    roles: ['run', 'fault', 'speed', 'current'],
  },
  motor: {
    kind: 'motor',
    name: 'Thẻ động cơ',
    description: 'Ký hiệu động cơ (chạy/lỗi), tốc độ và dòng điện.',
    size: { width: 296, height: 208 },
    roles: ['run', 'fault', 'speed', 'current'],
  },
  valve: {
    kind: 'valve',
    name: 'Thẻ van',
    description: 'Ký hiệu van (mở/lỗi) và độ mở.',
    size: { width: 296, height: 176 },
    roles: ['open', 'fault', 'position'],
  },
  tank: {
    kind: 'tank',
    name: 'Thẻ bồn',
    description: 'Bồn với mức, đèn mức cao và mức thấp.',
    size: { width: 296, height: 320 },
    roles: ['level', 'high', 'low'],
  },
  sensor: {
    kind: 'sensor',
    name: 'Thẻ cảm biến',
    description: 'Giá trị đo và đèn cảnh báo.',
    size: { width: 232, height: 136 },
    roles: ['value', 'fault'],
  },
};

export const EQUIPMENT_KINDS = Object.keys(
  EQUIPMENT_TEMPLATES,
) as EquipmentKind[];

/** Accent-free words that name each kind in a request or a quick command. */
export const EQUIPMENT_ALIASES: Record<EquipmentKind, string[]> = {
  pump: ['pump', 'bom', 'may bom'],
  motor: ['motor', 'dong co', 'mo to', 'quat'],
  valve: ['valve', 'van'],
  tank: ['tank', 'bon', 'be', 'thung', 'silo'],
  sensor: ['sensor', 'cam bien', 'dong ho', 'ap suat', 'nhiet do', 'luu luong'],
};

type Widget = ScreenDesignWidgetDto;

function widget(
  type: string,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  config: Record<string, unknown> = {},
): Widget {
  return {
    id: randomUUID(),
    name,
    type,
    position: { x, y, width, height, rotation: 0, zIndex: 0 },
    visible: true,
    locked: false,
    config,
    bindings: [],
    actions: [],
  };
}

/** Widgets of a card at (x, y) with the slots to bind. Positions are absolute. */
export function buildEquipmentCard(
  kind: EquipmentKind,
  label: string,
  origin: { x: number; y: number },
  zIndex = 0,
): { widgets: Widget[]; slots: TemplateSlot[] } {
  const { size } = EQUIPMENT_TEMPLATES[kind];
  const { x, y } = origin;
  const panel = widget('PANEL', label, x, y, size.width, size.height, {
    title: label,
  });
  const widgets: Widget[] = [panel];
  const slots: TemplateSlot[] = [];
  const inner = { x: x + 16, y: y + 48 };

  if (kind === 'pump' || kind === 'motor') {
    const icon = kind === 'pump' ? 'rotate-cw' : 'cog';
    widgets.push(
      widget('ICON', `${label} - ký hiệu`, inner.x, inner.y, 112, 112, {
        label,
        iconSet: 'lucide',
        icon,
        iconStatusEnabled: true,
        iconStatusProperty: 'running',
        iconShowStatus: true,
      }),
      widget(
        'NUMERIC_VALUE',
        `${label} - tốc độ`,
        inner.x + 128,
        inner.y,
        136,
        52,
        {
          label: 'Tốc độ',
          unit: 'Hz',
          decimals: 1,
        },
      ),
      widget(
        'NUMERIC_VALUE',
        `${label} - dòng điện`,
        inner.x + 128,
        inner.y + 60,
        136,
        52,
        {
          label: 'Dòng điện',
          unit: 'A',
          decimals: 1,
        },
      ),
    );
    slots.push(
      { role: 'run', widget: 1, property: 'running' },
      { role: 'fault', widget: 1, property: 'alarm' },
      { role: 'speed', widget: 2, property: 'value', unit: 'Hz' },
      { role: 'current', widget: 3, property: 'value', unit: 'A' },
    );
  } else if (kind === 'valve') {
    widgets.push(
      widget('ICON', `${label} - ký hiệu`, inner.x, inner.y, 96, 96, {
        ...{
          label,
        },
        ...{
          iconSet: 'lucide',
          icon: 'wind',
          iconStatusEnabled: true,
          iconStatusProperty: 'open',
          iconStatusActiveStates: ['open', 'opened', '1', 'true', 'on'],
          iconShowStatus: true,
          iconHideGraphic: false,
        },
      }),
      widget(
        'NUMERIC_VALUE',
        `${label} - độ mở`,
        inner.x + 128,
        inner.y + 20,
        136,
        52,
        {
          label: 'Độ mở',
          unit: '%',
          decimals: 0,
        },
      ),
    );
    slots.push(
      { role: 'open', widget: 1, property: 'open' },
      { role: 'fault', widget: 1, property: 'alarm' },
      { role: 'position', widget: 2, property: 'value', unit: '%' },
    );
  } else if (kind === 'tank') {
    widgets.push(
      widget('ICON', `${label} - mức`, inner.x, inner.y, 128, 248, {
        ...{
          min: 0,
          max: 100,
          unit: '%',
        },
        ...{
          iconSet: 'scada',
          symbol: 'cylindrical-tank',
          iconLevelProperty: 'value',
          iconLevelColorProperty: 'color',
          scadaLevelMin: 0,
          scadaLevelMax: 100,
          scadaLevelColor: '#38bdf8',
          iconShowValue: true,
        },
      }),
      widget('LED', `${label} - mức cao`, inner.x + 152, inner.y + 8, 112, 64, {
        label: 'Mức cao',
        colorOn: '#f59e0b',
      }),
      widget(
        'LED',
        `${label} - mức thấp`,
        inner.x + 152,
        inner.y + 88,
        112,
        64,
        {
          label: 'Mức thấp',
          colorOn: '#f59e0b',
        },
      ),
    );
    slots.push(
      { role: 'level', widget: 1, property: 'value', unit: '%' },
      { role: 'high', widget: 2, property: 'value' },
      { role: 'low', widget: 3, property: 'value' },
    );
  } else {
    widgets.push(
      widget('NUMERIC_VALUE', `${label} - giá trị`, inner.x, inner.y, 136, 64, {
        label,
        decimals: 1,
      }),
      widget('LED', `${label} - cảnh báo`, inner.x + 144, inner.y, 56, 64, {
        label: 'Lỗi',
        colorOn: '#ef4444',
      }),
    );
    slots.push(
      { role: 'value', widget: 1, property: 'value' },
      { role: 'fault', widget: 2, property: 'value' },
    );
  }
  widgets.forEach((item, index) => {
    item.position = { ...item.position, zIndex: zIndex + index };
  });
  return { widgets, slots };
}

/** Kind named by accent-free text ("bom p101" → pump). */
export function equipmentKindOf(normalized: string): EquipmentKind | undefined {
  const padded = ` ${normalized} `;
  for (const kind of EQUIPMENT_KINDS)
    if (EQUIPMENT_ALIASES[kind].some((alias) => padded.includes(` ${alias} `)))
      return kind;
  return undefined;
}
