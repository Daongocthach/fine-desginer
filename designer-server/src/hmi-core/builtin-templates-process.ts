/** Built-in template components: process equipment (pump, valve, tank, pipe). */
import { QUALITY_BADGE, template } from './builtin-template';
import type { ComponentVersionRecord } from './types';

export const PUMP_BUILTIN: ComponentVersionRecord = template(
  'pump',
  'Pump',
  'process',
  'Centrifugal pump symbol with running, fault and speed.',
  {
    props: {
      label: {
        type: 'string',
        default: 'P-101',
        label: 'Label',
        translatable: true,
        group: 'content',
      },
      running: {
        type: 'boolean',
        default: false,
        label: 'Running',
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
      speed: {
        type: 'number',
        default: 0,
        label: 'Speed',
        unit: '%',
        bindable: true,
        group: 'data',
      },
      direction: {
        type: 'enum',
        options: ['right', 'left'],
        default: 'right',
        label: 'Direction',
        group: 'style',
      },
      showSpeed: {
        type: 'boolean',
        default: true,
        label: 'Show speed',
        group: 'content',
      },
    },
    styleProps: {
      runningColor: { type: 'color', default: '#22c55e', label: 'Running' },
      stoppedColor: { type: 'color', default: '#94a3b8', label: 'Stopped' },
      faultColor: { type: 'color', default: '#ef4444', label: 'Fault' },
    },
    events: [{ name: 'click' }],
    size: {
      width: 120,
      height: 130,
      minWidth: 48,
      minHeight: 56,
      resizable: true,
    },
    sampleStates: {
      running: { running: true, speed: 75 },
      stopped: { running: false, speed: 0 },
      fault: { fault: true },
    },
    ai: {
      keywords: ['pump', 'bơm', 'motor pump', 'centrifugal'],
      description: 'Pump; bind running (bool), fault (bool), speed (number %).',
      usage: 'Use one instance per pump; set label to the equipment tag.',
    },
  },
  `<div class="p" fd-event="click" fd-class-run="props.running &amp;&amp; !props.fault" fd-class-fault="props.fault" role="img" aria-label="{{ props.label }}">
  <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" class="sym" fd-class-left="props.direction == 'left'">
    <defs><linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.35"/><stop offset="1" stop-color="#000000" stop-opacity="0.15"/></linearGradient></defs>
    <rect x="58" y="14" width="34" height="18" rx="2" class="fill"/>
    <circle cx="44" cy="54" r="34" class="fill"/>
    <circle cx="44" cy="54" r="34" fill="url(#body)"/>
    <g class="rotor"><path d="M44 30 L52 54 L44 78 L36 54 Z" class="blade"/><path d="M20 54 L44 46 L68 54 L44 62 Z" class="blade"/></g>
    <rect x="10" y="88" width="68" height="8" rx="2" class="base"/>
  </svg>
  <div class="cap"><span>{{ props.label }}</span><b fd-if="props.showSpeed">{{ format(props.speed, 0, '%') }}</b></div>
</div>${QUALITY_BADGE}`,
  `.p{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;gap:2px;--c:var(--fd-stoppedColor,#94a3b8)}
.p.run{--c:var(--fd-runningColor,#22c55e)}.p.fault{--c:var(--fd-faultColor,#ef4444)}
.sym{flex:1;min-height:0;width:100%}.sym.left{transform:scaleX(-1)}
.fill{fill:var(--c);stroke:rgba(0,0,0,.35);stroke-width:2}
.blade{fill:rgba(255,255,255,.85)}.base{fill:#475569}
.rotor{transform-origin:44px 54px;transform-box:view-box}
.p.run .rotor{animation:spin 1.2s linear infinite}
.p.fault .sym{animation:alarm 1s steps(2) infinite}
.cap{display:flex;gap:6px;font-size:12px;line-height:1.2;white-space:nowrap}.cap b{font-variant-numeric:tabular-nums}
@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes alarm{0%{opacity:1}100%{opacity:.4}}`,
);

export const VALVE_BUILTIN: ComponentVersionRecord = template(
  'valve',
  'Valve',
  'process',
  'Two-way valve with open, closed and fault states.',
  {
    props: {
      label: {
        type: 'string',
        default: 'V-101',
        label: 'Label',
        translatable: true,
        group: 'content',
      },
      open: {
        type: 'boolean',
        default: false,
        label: 'Open',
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
      orientation: {
        type: 'enum',
        options: ['horizontal', 'vertical'],
        default: 'horizontal',
        label: 'Orientation',
        group: 'style',
      },
    },
    styleProps: {
      openColor: { type: 'color', default: '#22c55e', label: 'Open' },
      closedColor: { type: 'color', default: '#94a3b8', label: 'Closed' },
      faultColor: { type: 'color', default: '#ef4444', label: 'Fault' },
    },
    events: [{ name: 'click' }],
    size: {
      width: 90,
      height: 90,
      minWidth: 32,
      minHeight: 32,
      resizable: true,
    },
    sampleStates: {
      open: { open: true },
      closed: { open: false },
      fault: { fault: true },
    },
    ai: {
      keywords: ['valve', 'van', 'shutoff'],
      description: 'Valve; bind open (bool) and fault (bool).',
    },
  },
  `<div class="v" fd-event="click" fd-class-open="props.open &amp;&amp; !props.fault" fd-class-fault="props.fault" role="img" aria-label="{{ props.label }}">
  <svg viewBox="0 0 100 70" class="sym" fd-class-vert="props.orientation == 'vertical'">
    <rect x="46" y="4" width="8" height="22" class="stem"/><rect x="30" y="2" width="40" height="8" rx="2" class="stem"/>
    <path d="M6 22 L50 46 L6 70 Z" class="fill"/><path d="M94 22 L50 46 L94 70 Z" class="fill"/>
  </svg>
  <div class="cap">{{ props.label }}</div>
</div>${QUALITY_BADGE}`,
  `.v{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;--c:var(--fd-closedColor,#94a3b8)}
.v.open{--c:var(--fd-openColor,#22c55e)}.v.fault{--c:var(--fd-faultColor,#ef4444)}
.sym{flex:1;min-height:0;width:100%}.sym.vert{transform:rotate(90deg)}
.fill{fill:var(--c);stroke:rgba(0,0,0,.4);stroke-width:2;transition:fill .3s}
.stem{fill:#475569}.cap{font-size:12px;white-space:nowrap}
.v.fault .fill{animation:alarm 1s steps(2) infinite}
@keyframes alarm{0%{opacity:1}100%{opacity:.4}}`,
);

export const TANK_BUILTIN: ComponentVersionRecord = template(
  'tank',
  'Tank',
  'process',
  'Vertical tank with animated level, thresholds and value.',
  {
    props: {
      label: {
        type: 'string',
        default: 'T-101',
        label: 'Label',
        translatable: true,
        group: 'content',
      },
      level: {
        type: 'number',
        default: 50,
        label: 'Level',
        bindable: true,
        group: 'data',
      },
      min: { type: 'number', default: 0, label: 'Min', group: 'data' },
      max: { type: 'number', default: 100, label: 'Max', group: 'data' },
      unit: { type: 'string', default: '%', label: 'Unit', group: 'content' },
      high: {
        type: 'number',
        default: 90,
        label: 'High alarm',
        group: 'data',
      },
      low: { type: 'number', default: 10, label: 'Low alarm', group: 'data' },
    },
    styleProps: {
      liquidColor: { type: 'color', default: '#0ea5e9', label: 'Liquid' },
      alarmColor: { type: 'color', default: '#ef4444', label: 'Alarm' },
    },
    events: [{ name: 'click' }],
    size: {
      width: 140,
      height: 220,
      minWidth: 60,
      minHeight: 100,
      resizable: true,
    },
    sampleStates: {
      normal: { level: 55 },
      high: { level: 95 },
      low: { level: 5 },
    },
    ai: {
      keywords: ['tank', 'bồn', 'bể', 'level', 'mức', 'silo'],
      description: 'Tank; bind level (number) between min and max.',
    },
  },
  `<div class="k" fd-event="click" fd-class-alarm="props.level &gt;= props.high || props.level &lt;= props.low">
  <div class="shell">
    <div class="liquid" fd-style-height="concat(pct(props.level, props.min, props.max), '%')"></div>
    <div class="mark hi" fd-style-bottom="concat(pct(props.high, props.min, props.max), '%')"></div>
    <div class="mark lo" fd-style-bottom="concat(pct(props.low, props.min, props.max), '%')"></div>
    <div class="val">{{ format(props.level, 1, props.unit) }}</div>
  </div>
  <div class="cap">{{ props.label }}</div>
</div>${QUALITY_BADGE}`,
  `.k{width:100%;height:100%;display:flex;flex-direction:column;gap:4px}
.shell{position:relative;flex:1;min-height:0;border:3px solid #475569;border-radius:14px 14px 8px 8px;overflow:hidden;background:rgba(148,163,184,.15)}
.liquid{position:absolute;left:0;right:0;bottom:0;background:var(--fd-liquidColor,#0ea5e9);transition:height .6s ease}
.k.alarm .liquid{background:var(--fd-alarmColor,#ef4444)}
.mark{position:absolute;left:0;width:18%;height:2px;background:#f59e0b}
.val{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px;color:#0f172a;text-shadow:0 1px 2px rgba(255,255,255,.7);font-variant-numeric:tabular-nums}
.cap{text-align:center;font-size:12px}`,
);

export const PIPE_BUILTIN: ComponentVersionRecord = template(
  'pipe',
  'Pipe',
  'process',
  'Straight pipe segment with flow animation.',
  {
    props: {
      flowing: {
        type: 'boolean',
        default: false,
        label: 'Flowing',
        bindable: true,
        group: 'data',
      },
      orientation: {
        type: 'enum',
        options: ['horizontal', 'vertical'],
        default: 'horizontal',
        label: 'Orientation',
        group: 'style',
      },
      reverse: {
        type: 'boolean',
        default: false,
        label: 'Reverse flow',
        group: 'style',
      },
    },
    styleProps: {
      color: { type: 'color', default: '#64748b', label: 'Pipe' },
      flowColor: { type: 'color', default: '#38bdf8', label: 'Flow' },
    },
    events: [],
    size: {
      width: 200,
      height: 24,
      minWidth: 8,
      minHeight: 8,
      resizable: true,
    },
    sampleStates: { flowing: { flowing: true }, idle: { flowing: false } },
    ai: {
      keywords: ['pipe', 'đường ống', 'ống', 'line', 'flow'],
      description:
        'Pipe segment; bind flowing (bool). Use vertical orientation for risers.',
    },
  },
  `<div class="pp" fd-class-vert="props.orientation == 'vertical'" fd-class-flow="props.flowing" fd-class-rev="props.reverse"><div class="core"></div></div>`,
  `.pp{width:100%;height:100%;background:var(--fd-color,#64748b);border-radius:4px;position:relative;overflow:hidden;box-shadow:inset 0 2px 0 rgba(255,255,255,.25),inset 0 -2px 0 rgba(0,0,0,.25)}
.core{position:absolute;left:0;right:0;top:35%;height:30%;opacity:0}
.pp.vert .core{top:0;bottom:0;left:35%;width:30%;height:auto}
.pp.flow .core{opacity:1;background:repeating-linear-gradient(90deg,var(--fd-flowColor,#38bdf8) 0 12px,transparent 12px 24px);background-size:24px 100%;animation:flow .8s linear infinite}
.pp.flow.vert .core{background:repeating-linear-gradient(180deg,var(--fd-flowColor,#38bdf8) 0 12px,transparent 12px 24px);background-size:100% 24px;animation:flowv .8s linear infinite}
.pp.rev .core{animation-direction:reverse}
@keyframes flow{from{background-position:0 0}to{background-position:24px 0}}
@keyframes flowv{from{background-position:0 0}to{background-position:0 24px}}`,
);
