import { randomUUID } from 'node:crypto';
import { migrateRetiredEquipment } from '../../../hmi-core/retired-equipment';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import type { TagRole } from './tag-roles';

/**
 * Equipment built from native catalog widgets. Pumps, motors and valves are
 * one SCADA icon whose status colors and animation follow the bound tags;
 * tanks and sensors are small cards. Each slot says which tag role feeds
 * which bindable property, so the equipment can be bound automatically.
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
    name: 'Bơm (SCADA icon)',
    description:
      'Ký hiệu bơm SCADA: màu và chuyển động theo trạng thái chạy/lỗi.',
    size: { width: 240, height: 140 },
    roles: ['run', 'fault'],
  },
  motor: {
    kind: 'motor',
    name: 'Động cơ (SCADA icon)',
    description: 'Ký hiệu động cơ SCADA: màu theo trạng thái chạy/lỗi.',
    size: { width: 200, height: 150 },
    roles: ['run', 'fault'],
  },
  valve: {
    kind: 'valve',
    name: 'Van (SCADA icon)',
    description: 'Ký hiệu van SCADA: màu theo trạng thái mở/lỗi.',
    size: { width: 120, height: 120 },
    roles: ['open', 'fault'],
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

/** Status light: an icon dot, built the way saved LED widgets are converted. */
function light(
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  config: Record<string, unknown>,
): Widget {
  return migrateRetiredEquipment(
    widget('LED', name, x, y, width, height, config),
  );
}

/** SCADA symbols drawing each kind that is a single icon. */
const SYMBOLS: Partial<Record<EquipmentKind, string>> = {
  pump: 'template-motor-pump',
  motor: 'template-motor',
  valve: 'template-valve',
};

/**
 * Widgets of the equipment at (x, y) with the slots to bind. Positions are
 * absolute; the content of a card is a child of its PANEL.
 */
export function buildEquipmentCard(
  kind: EquipmentKind,
  label: string,
  origin: { x: number; y: number },
  zIndex = 0,
): { widgets: Widget[]; slots: TemplateSlot[] } {
  const { size } = EQUIPMENT_TEMPLATES[kind];
  const { x, y } = origin;
  const symbol = SYMBOLS[kind];
  if (symbol) {
    const valve = kind === 'valve';
    const icon = widget('ICON', label, x, y, size.width, size.height, {
      label,
      iconSet: 'scada',
      symbol,
      iconStatusEnabled: true,
      iconStatusProperty: valve ? 'open' : 'running',
      ...(valve
        ? { iconStatusActiveStates: ['open', 'opened', '1', 'true', 'on'] }
        : {}),
      iconShowStatus: true,
      // Pumps and motors turn while running.
      ...(valve ? {} : { animMode: 'condition' }),
    });
    icon.position = { ...icon.position, zIndex };
    return {
      widgets: [icon],
      slots: [
        {
          role: valve ? 'open' : 'run',
          widget: 0,
          property: valve ? 'open' : 'running',
        },
        { role: 'fault', widget: 0, property: 'alarm' },
      ],
    };
  }
  const panel = widget('PANEL', label, x, y, size.width, size.height, {
    title: label,
  });
  const widgets: Widget[] = [panel];
  const slots: TemplateSlot[] = [];
  const inner = { x: x + 16, y: y + 48 };

  if (kind === 'tank') {
    widgets.push(
      widget('ICON', `${label} - mức`, inner.x, inner.y, 128, 248, {
        ...{
          min: 0,
          max: 100,
          unit: '%',
        },
        ...{
          iconSet: 'scada',
          symbol: 'template-water-tank',
          iconLevelProperty: 'value',
          iconLevelColorProperty: 'color',
          scadaLevelMin: 0,
          scadaLevelMax: 100,
          scadaLevelColor: '#38bdf8',
          iconShowValue: true,
        },
      }),
      light(`${label} - mức cao`, inner.x + 152, inner.y + 8, 112, 64, {
        label: 'Mức cao',
        colorOn: '#f59e0b',
      }),
      light(`${label} - mức thấp`, inner.x + 152, inner.y + 88, 112, 64, {
        label: 'Mức thấp',
        colorOn: '#f59e0b',
      }),
    );
    slots.push(
      { role: 'level', widget: 1, property: 'value', unit: '%' },
      { role: 'high', widget: 2, property: 'value' },
      { role: 'low', widget: 3, property: 'value' },
    );
  } else {
    widgets.push(
      widget('TEXT', `${label} - giá trị`, inner.x, inner.y, 136, 64, {
        text: '--',
        fontSize: 24,
        fontWeight: 700,
        align: 'center',
        verticalAlign: 'middle',
      }),
      light(`${label} - cảnh báo`, inner.x + 144, inner.y, 56, 64, {
        label: 'Lỗi',
        colorOn: '#ef4444',
      }),
    );
    slots.push(
      { role: 'value', widget: 1, property: 'text' },
      { role: 'fault', widget: 2, property: 'value' },
    );
  }
  widgets.forEach((item, index) => {
    item.position = { ...item.position, zIndex: zIndex + index };
    // The card is one layer: its content moves and is removed with the panel.
    if (index > 0) item.parentWidgetId = panel.id;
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
