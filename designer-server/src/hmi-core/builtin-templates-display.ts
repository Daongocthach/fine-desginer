/** Built-in template components: value displays (metric, indicator, gauge, trend, table). */
import { QUALITY_BADGE, template } from './builtin-template';
import type { ComponentVersionRecord } from './types';

export const METRIC_BUILTIN: ComponentVersionRecord = template(
  'metric',
  'Metric',
  'display',
  'Label, numeric value and unit with data-quality indication.',
  {
    props: {
      label: {
        type: 'string',
        default: 'Value',
        label: 'Label',
        translatable: true,
        group: 'content',
      },
      value: {
        type: 'number',
        default: 0,
        label: 'Value',
        bindable: true,
        group: 'data',
      },
      unit: { type: 'string', default: '', label: 'Unit', group: 'content' },
      decimals: {
        type: 'number',
        default: 1,
        min: 0,
        max: 6,
        label: 'Decimals',
        group: 'content',
      },
    },
    styleProps: {
      accent: { type: 'color', default: '#0ea5e9', label: 'Accent' },
      valueColor: { type: 'color', default: 'inherit', label: 'Value color' },
    },
    events: [{ name: 'click' }],
    size: {
      width: 180,
      height: 84,
      minWidth: 80,
      minHeight: 48,
      resizable: true,
    },
    sampleStates: { normal: { value: 42.5 }, high: { value: 98.7 } },
    ai: {
      keywords: [
        'metric',
        'kpi',
        'value',
        'number',
        'reading',
        'chỉ số',
        'giá trị',
        'số liệu',
      ],
      description: 'KPI tile showing one bound numeric value with unit.',
    },
  },
  `<div class="m" fd-event="click" fd-class-dim="quality.value != 'good' &amp;&amp; quality.value != null">
  <div class="l">{{ props.label }}</div>
  <div class="v"><span>{{ format(props.value, props.decimals) }}</span><small fd-if="props.unit">{{ props.unit }}</small></div>
</div>${QUALITY_BADGE}`,
  `.m{width:100%;height:100%;box-sizing:border-box;padding:8px 12px;border-left:4px solid var(--fd-accent,#0ea5e9);display:flex;flex-direction:column;justify-content:center;gap:2px}
.l{font-size:12px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.v{font-size:26px;font-weight:700;color:var(--fd-valueColor,inherit);font-variant-numeric:tabular-nums;white-space:nowrap}
.v small{font-size:13px;font-weight:500;margin-left:4px;opacity:.7}
.m.dim .v{opacity:.45}`,
);

export const INDICATOR_BUILTIN: ComponentVersionRecord = template(
  'indicator',
  'Indicator',
  'display',
  'Status lamp with label.',
  {
    props: {
      on: {
        type: 'boolean',
        default: false,
        label: 'On',
        bindable: true,
        group: 'data',
      },
      fault: {
        type: 'boolean',
        default: false,
        label: 'Fault',
        bindable: true,
        group: 'data',
      },
      label: {
        type: 'string',
        default: 'Status',
        label: 'Label',
        translatable: true,
        group: 'content',
      },
    },
    styleProps: {
      onColor: { type: 'color', default: '#22c55e', label: 'On color' },
      offColor: { type: 'color', default: '#64748b', label: 'Off color' },
      faultColor: { type: 'color', default: '#ef4444', label: 'Fault color' },
    },
    events: [{ name: 'click' }],
    size: {
      width: 140,
      height: 36,
      minWidth: 24,
      minHeight: 20,
      resizable: true,
    },
    sampleStates: {
      on: { on: true },
      off: { on: false },
      fault: { fault: true },
    },
    ai: {
      keywords: ['indicator', 'led', 'lamp', 'status', 'đèn', 'trạng thái'],
      description: 'Boolean status lamp; bind "on" and optionally "fault".',
    },
  },
  `<div class="i" fd-event="click"><span class="lamp" fd-class-on="props.on" fd-class-fault="props.fault"></span><span class="txt">{{ props.label }}</span></div>${QUALITY_BADGE}`,
  `.i{width:100%;height:100%;display:flex;align-items:center;gap:8px}
.lamp{width:16px;height:16px;flex:none;border-radius:9999px;background:var(--fd-offColor,#64748b);box-shadow:inset 0 0 0 2px rgba(0,0,0,.15)}
.lamp.on{background:var(--fd-onColor,#22c55e);box-shadow:0 0 8px var(--fd-onColor,#22c55e)}
.lamp.fault{background:var(--fd-faultColor,#ef4444);animation:blink 1s steps(2) infinite}
.txt{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@keyframes blink{0%{opacity:1}100%{opacity:.25}}`,
);

export const GAUGE_BUILTIN: ComponentVersionRecord = template(
  'gauge',
  'Gauge',
  'display',
  'Radial gauge with value and unit.',
  {
    props: {
      label: {
        type: 'string',
        default: 'Pressure',
        label: 'Label',
        translatable: true,
        group: 'content',
      },
      value: {
        type: 'number',
        default: 0,
        label: 'Value',
        bindable: true,
        group: 'data',
      },
      min: { type: 'number', default: 0, label: 'Min', group: 'data' },
      max: { type: 'number', default: 100, label: 'Max', group: 'data' },
      unit: { type: 'string', default: '', label: 'Unit', group: 'content' },
      decimals: {
        type: 'number',
        default: 1,
        min: 0,
        max: 6,
        label: 'Decimals',
        group: 'content',
      },
    },
    styleProps: {
      arcColor: { type: 'color', default: '#0ea5e9', label: 'Arc' },
      trackColor: { type: 'color', default: '#e2e8f0', label: 'Track' },
    },
    events: [{ name: 'click' }],
    size: {
      width: 180,
      height: 150,
      minWidth: 80,
      minHeight: 70,
      resizable: true,
    },
    sampleStates: {
      low: { value: 12 },
      mid: { value: 50 },
      high: { value: 96 },
    },
    ai: {
      keywords: ['gauge', 'đồng hồ', 'dial', 'meter', 'áp suất', 'pressure'],
      description: 'Radial gauge; bind value (number) within min..max.',
    },
  },
  `<div class="g" fd-event="click">
  <svg viewBox="0 0 120 80" class="dial">
    <path d="M10 70 A50 50 0 0 1 110 70" class="track" pathLength="100"/>
    <path d="M10 70 A50 50 0 0 1 110 70" class="arc" pathLength="100" stroke-dasharray="{{ pct(props.value, props.min, props.max) }} 100"/>
    <text x="60" y="62" text-anchor="middle" class="num">{{ fixed(props.value, props.decimals) }}</text>
    <text x="60" y="76" text-anchor="middle" class="unit">{{ props.unit }}</text>
  </svg>
  <div class="cap">{{ props.label }}</div>
</div>${QUALITY_BADGE}`,
  `.g{width:100%;height:100%;display:flex;flex-direction:column;align-items:center}
.dial{flex:1;min-height:0;width:100%}
.track{fill:none;stroke:var(--fd-trackColor,#e2e8f0);stroke-width:10;stroke-linecap:round}
.arc{fill:none;stroke:var(--fd-arcColor,#0ea5e9);stroke-width:10;stroke-linecap:round;transition:stroke-dasharray .5s}
.num{font-size:18px;font-weight:700;fill:currentColor}.unit{font-size:9px;fill:currentColor;opacity:.7}
.cap{font-size:12px}`,
);

export const TREND_BUILTIN: ComponentVersionRecord = template(
  'trend',
  'Trend chart',
  'charts',
  'Live line chart of a bound value (client-side history).',
  {
    props: {
      label: {
        type: 'string',
        default: 'Trend',
        label: 'Label',
        translatable: true,
        group: 'content',
      },
      value: {
        type: 'number',
        default: 0,
        label: 'Value',
        bindable: true,
        group: 'data',
      },
      min: { type: 'number', default: 0, label: 'Min', group: 'data' },
      max: { type: 'number', default: 100, label: 'Max', group: 'data' },
      points: {
        type: 'number',
        default: 120,
        min: 10,
        max: 600,
        label: 'Points',
        group: 'data',
      },
    },
    styleProps: {
      lineColor: { type: 'color', default: '#0ea5e9', label: 'Line' },
    },
    events: [],
    size: {
      width: 420,
      height: 220,
      minWidth: 160,
      minHeight: 100,
      resizable: true,
    },
    ai: {
      keywords: [
        'chart',
        'trend',
        'biểu đồ',
        'đồ thị',
        'line chart',
        'history',
      ],
      description:
        'Live trend; bind value (number). History is kept only while the screen is open (not a historian).',
    },
  },
  `<div class="tr"><div class="h">{{ props.label }}</div><fd-chart class="c" value="{{ props.value }}" min="{{ props.min }}" max="{{ props.max }}" points="{{ props.points }}" color="var(--fd-lineColor, #0ea5e9)"/></div>${QUALITY_BADGE}`,
  `.tr{width:100%;height:100%;display:flex;flex-direction:column;gap:4px}.h{font-size:12px;font-weight:600}.c{flex:1;min-height:0}`,
);

export const TABLE_BUILTIN: ComponentVersionRecord = template(
  'table',
  'Data table',
  'data',
  'Table of rows from a bound array or JSON value.',
  {
    props: {
      rows: {
        type: 'json',
        default: [],
        label: 'Rows',
        bindable: true,
        group: 'data',
      },
      columns: {
        type: 'string',
        default: 'Name:name,Value:value',
        label: 'Columns (Label:key,…)',
        group: 'content',
      },
    },
    events: [],
    size: {
      width: 420,
      height: 200,
      minWidth: 120,
      minHeight: 60,
      resizable: true,
    },
    sampleStates: {
      filled: {
        rows: [
          { name: 'A', value: 1 },
          { name: 'B', value: 2 },
        ],
      },
    },
    ai: {
      keywords: ['table', 'bảng', 'list', 'grid data'],
      description:
        'Table; columns as "Label:key,…", rows bound to an array tag or json.',
    },
  },
  `<div class="tb"><fd-table rows="{{ props.rows }}" columns="{{ props.columns }}"/></div>`,
  `.tb{width:100%;height:100%;overflow:auto;font-size:13px}`,
);
