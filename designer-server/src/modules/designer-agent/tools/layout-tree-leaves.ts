import { BadRequestException } from '@nestjs/common';
import type { LayoutNode, LeafKind } from './layout-tree-parse';
import { optNumber, optString, type ToolArgs } from './tool-args';

/**
 * Native widget of each content kind of a layout tree: type, natural size and
 * config. Colors are left to the project theme except state colors.
 */

export interface LeafSpec {
  type: string;
  height: number;
  /** Natural width; undefined = takes the width it is given (fill). */
  width?: number;
  config: ToolArgs;
  /** Property a single tag binds to; charts take all tags as series. */
  bind?: string;
  series?: boolean;
}

export const STATE_COLORS: Record<string, string> = {
  ok: '#16a34a',
  running: '#16a34a',
  normal: '#16a34a',
  warn: '#d97706',
  warning: '#d97706',
  fault: '#dc2626',
  alarm: '#dc2626',
  error: '#dc2626',
  off: '#64748b',
  stopped: '#64748b',
  info: '#2563eb',
};

const text = (node: LayoutNode, ...keys: string[]) => {
  for (const key of keys) {
    const value = node.props[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return undefined;
};

/** Rough text width at a font size (Latin/Vietnamese UI fonts). */
export function textWidth(value: string, fontSize: number) {
  return Math.ceil(value.length * fontSize * 0.56);
}

function required(node: LayoutNode, ...keys: string[]) {
  const value = text(node, ...keys);
  if (!value)
    throw new BadRequestException(`${node.path}: ${node.kind} needs ${keys[0]}.`);
  return value;
}

function extra(node: LayoutNode): ToolArgs {
  const config = node.props.config;
  return config && typeof config === 'object' && !Array.isArray(config)
    ? (config as ToolArgs)
    : {};
}

export function leafSpec(
  node: LayoutNode,
  defaults: (type: string) => { width: number; height: number } | undefined,
): LeafSpec {
  const kind = node.kind as LeafKind;
  const icon = optString(node.props, 'icon', 80);
  const spec = ((): LeafSpec => {
    switch (kind) {
      case 'title':
        return {
          type: 'TEXT',
          height: 32,
          config: {
            text: required(node, 'text', 'title'),
            fontSize: optNumber(node.props, 'size', { min: 14, max: 64 }) ?? 22,
            fontWeight: 600,
            align: 'left',
          },
        };
      case 'text':
        return {
          type: 'TEXT',
          height: 22,
          config: {
            text: required(node, 'text'),
            fontSize: 15,
            align: text(node, 'align') ?? 'left',
          },
          bind: 'text',
        };
      case 'label':
        return {
          type: 'TEXT',
          height: 18,
          config: {
            text: required(node, 'text', 'label').toUpperCase(),
            fontSize: 12,
            fontWeight: 600,
            letterSpacing: 0.4,
            align: 'left',
          },
        };
      case 'value': {
        const unit = text(node, 'unit');
        const value = text(node, 'value') ?? '—';
        return {
          type: 'TEXT',
          height: 36,
          config: {
            text: unit ? `${value} ${unit}` : value,
            fontSize: optNumber(node.props, 'size', { min: 12, max: 72 }) ?? 28,
            fontWeight: 600,
            align: 'left',
          },
          bind: 'text',
        };
      }
      case 'status': {
        const label = required(node, 'text', 'label');
        const state = (text(node, 'state') ?? 'ok').toLowerCase();
        return {
          type: 'TEXT',
          height: 28,
          width: textWidth(label, 13) + 28,
          config: {
            text: label,
            fontSize: 13,
            fontWeight: 600,
            align: 'center',
            color: '#ffffff',
            background: STATE_COLORS[state] ?? STATE_COLORS.ok,
            radius: 14,
          },
          bind: 'text',
        };
      }
      case 'button': {
        const label = required(node, 'text', 'label');
        return {
          type: 'BUTTON',
          height: 40,
          width: Math.max(96, textWidth(label, 15) + (icon ? 64 : 40)),
          config: { text: label, fontSize: 15, ...(icon ? { icon } : {}) },
        };
      }
      case 'nav': {
        const label = required(node, 'text', 'label');
        return {
          type: 'NAVIGATION_BUTTON',
          height: 44,
          width: Math.max(120, textWidth(label, 15) + (icon ? 64 : 40)),
          config: {
            text: label,
            fontSize: 15,
            contentAlign: 'start',
            ...(icon ? { icon } : {}),
          },
        };
      }
      case 'trend':
        return { type: 'REALTIME_TREND', height: 280, config: {}, series: true };
      case 'chart': {
        const chart = (text(node, 'chart', 'chartType') ?? 'bar').toLowerCase();
        const type =
          chart === 'pie'
            ? 'PIE_CHART'
            : chart === 'donut'
              ? 'DONUT_CHART'
              : chart === 'area'
                ? 'AREA_CHART'
                : 'CHART';
        return {
          type,
          height: 280,
          config: type === 'CHART' ? { chartType: 'bar' } : {},
          series: true,
        };
      }
      case 'gauge':
        return {
          type: 'ICON',
          height: 180,
          width: 180,
          config: {
            iconSet: 'gauge',
            gaugeStyle: text(node, 'style') ?? 'classic',
            value: optNumber(node.props, 'value') ?? 0,
            min: optNumber(node.props, 'min') ?? 0,
            max: optNumber(node.props, 'max') ?? 100,
            ...(text(node, 'unit') ? { unit: text(node, 'unit') } : {}),
          },
          bind: 'value',
        };
      case 'level': {
        const vertical = text(node, 'orientation') === 'vertical';
        return {
          type: 'PROGRESS_BAR',
          height: vertical ? 160 : 24,
          ...(vertical ? { width: 48 } : {}),
          config: {
            orientation: vertical ? 'vertical' : 'horizontal',
            value: optNumber(node.props, 'value') ?? 50,
            showValue: true,
            ...(text(node, 'unit') ? { unit: text(node, 'unit') } : {}),
          },
          bind: 'value',
        };
      }
      case 'table':
        return { type: 'TAG_TABLE', height: 260, config: {} };
      case 'alarms':
        return { type: 'ALARM_INFO', height: 260, config: {} };
      case 'datetime':
        return { type: 'DATETIME', height: 32, width: 200, config: {} };
      case 'language':
        return { type: 'LANGUAGE_SELECTOR', height: 32, width: 48, config: {} };
      case 'image':
        return {
          type: 'IMAGE',
          height: 48,
          width: 48,
          config: { src: required(node, 'src'), objectFit: 'contain' },
        };
      case 'symbol':
        return {
          type: 'ICON',
          height: 140,
          width: 160,
          config: { iconSet: 'scada', symbol: required(node, 'symbol') },
        };
      case 'divider':
        return { type: 'LINE', height: 2, config: {} };
      case 'widget': {
        const type = required(node, 'widget').toUpperCase();
        const size = defaults(type);
        if (!size)
          throw new BadRequestException(
            `${node.path}: widget type ${type} is not in the catalog.`,
          );
        return { type, height: size.height, width: size.width, config: {} };
      }
      default:
        throw new BadRequestException(`${node.path}: ${kind} is a container.`);
    }
  })();
  // Native config keys the model adds win over the defaults above.
  spec.config = { ...spec.config, ...extra(node) };
  // A "widget" fills its slot unless sized; keep its catalog width only as a hint.
  if (kind === 'widget') spec.width = undefined;
  return spec;
}

/** Kinds that keep their natural width instead of filling a column. */
export function keepsNaturalWidth(spec: LeafSpec) {
  return spec.width !== undefined;
}
