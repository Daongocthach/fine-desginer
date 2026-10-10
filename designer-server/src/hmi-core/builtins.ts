/**
 * Built-in component catalog shipped with the application.
 *
 * Built-ins are immutable per version: a change to a template below must be
 * released as a new entry with `version + 1`, so published screens keep the
 * version they reference. Ids use the `builtin:` prefix and never collide with
 * project definitions (UUIDs).
 */
import type { ComponentManifest, ComponentRef, ComponentResolver, ComponentSource, ComponentVersionRecord, DocNode } from './types';

const QUALITY_CSS = `
:host{position:relative;width:100%;height:100%;display:block;font-family:inherit}
.fd-q{position:absolute;top:2px;right:2px;width:8px;height:8px;border-radius:9999px;display:none}
.fd-q.bad,.fd-q.missing,.fd-q.disconnected{display:block;background:#ef4444}
.fd-q.stale,.fd-q.uncertain{display:block;background:#f59e0b}
`;
const QUALITY_BADGE = `<span class="fd-q" fd-class-bad="quality.any == 'bad'" fd-class-missing="quality.any == 'missing'" fd-class-disconnected="quality.any == 'disconnected'" fd-class-stale="quality.any == 'stale'" fd-class-uncertain="quality.any == 'uncertain'" title="{{ quality.any }}"></span>`;

function template(
  key: string,
  name: string,
  category: string,
  description: string,
  manifest: ComponentManifest,
  markup: string,
  css: string,
): ComponentVersionRecord {
  return {
    definitionId: `builtin:${key}`,
    version: 1,
    status: 'PUBLISHED',
    key,
    name,
    category,
    description,
    source: { kind: 'template', manifest, template: markup.trim(), css: `${QUALITY_CSS}${css}` },
  };
}

const TEMPLATE_BUILTINS: ComponentVersionRecord[] = [
  template(
    'text',
    'Text',
    'basic',
    'Static or bound text label.',
    {
      props: {
        text: { type: 'string', default: 'Text', label: 'Text', bindable: true, translatable: true, group: 'content' },
        align: { type: 'enum', options: ['left', 'center', 'right'], default: 'left', label: 'Align', group: 'style' },
      },
      styleProps: { color: { type: 'color', default: 'inherit', label: 'Color' }, fontSize: { type: 'length', default: '16px', label: 'Font size' }, fontWeight: { type: 'string', default: '500', label: 'Weight' } },
      events: [{ name: 'click' }],
      size: { width: 160, height: 32, minWidth: 8, minHeight: 8, resizable: true },
      ai: { keywords: ['text', 'label', 'title', 'heading', 'chữ', 'nhãn', 'tiêu đề'], description: 'Single text line; bind "text" to show a tag value as text.' },
    },
    `<div class="t" fd-event="click" fd-class-center="props.align == 'center'" fd-class-right="props.align == 'right'">{{ props.text }}</div>${QUALITY_BADGE}`,
    `.t{width:100%;height:100%;display:flex;align-items:center;color:var(--fd-color,inherit);font-size:var(--fd-fontSize,16px);font-weight:var(--fd-fontWeight,500);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.t.center{justify-content:center}.t.right{justify-content:flex-end}`,
  ),
  template(
    'metric',
    'Metric',
    'display',
    'Label, numeric value and unit with data-quality indication.',
    {
      props: {
        label: { type: 'string', default: 'Value', label: 'Label', translatable: true, group: 'content' },
        value: { type: 'number', default: 0, label: 'Value', bindable: true, group: 'data' },
        unit: { type: 'string', default: '', label: 'Unit', group: 'content' },
        decimals: { type: 'number', default: 1, min: 0, max: 6, label: 'Decimals', group: 'content' },
      },
      styleProps: { accent: { type: 'color', default: '#0ea5e9', label: 'Accent' }, valueColor: { type: 'color', default: 'inherit', label: 'Value color' } },
      events: [{ name: 'click' }],
      size: { width: 180, height: 84, minWidth: 80, minHeight: 48, resizable: true },
      sampleStates: { normal: { value: 42.5 }, high: { value: 98.7 } },
      ai: { keywords: ['metric', 'kpi', 'value', 'number', 'reading', 'chỉ số', 'giá trị', 'số liệu'], description: 'KPI tile showing one bound numeric value with unit.' },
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
  ),
  template(
    'indicator',
    'Indicator',
    'display',
    'Status lamp with label.',
    {
      props: {
        on: { type: 'boolean', default: false, label: 'On', bindable: true, group: 'data' },
        fault: { type: 'boolean', default: false, label: 'Fault', bindable: true, group: 'data' },
        label: { type: 'string', default: 'Status', label: 'Label', translatable: true, group: 'content' },
      },
      styleProps: { onColor: { type: 'color', default: '#22c55e', label: 'On color' }, offColor: { type: 'color', default: '#64748b', label: 'Off color' }, faultColor: { type: 'color', default: '#ef4444', label: 'Fault color' } },
      events: [{ name: 'click' }],
      size: { width: 140, height: 36, minWidth: 24, minHeight: 20, resizable: true },
      sampleStates: { on: { on: true }, off: { on: false }, fault: { fault: true } },
      ai: { keywords: ['indicator', 'led', 'lamp', 'status', 'đèn', 'trạng thái'], description: 'Boolean status lamp; bind "on" and optionally "fault".' },
    },
    `<div class="i" fd-event="click"><span class="lamp" fd-class-on="props.on" fd-class-fault="props.fault"></span><span class="txt">{{ props.label }}</span></div>${QUALITY_BADGE}`,
    `.i{width:100%;height:100%;display:flex;align-items:center;gap:8px}
.lamp{width:16px;height:16px;flex:none;border-radius:9999px;background:var(--fd-offColor,#64748b);box-shadow:inset 0 0 0 2px rgba(0,0,0,.15)}
.lamp.on{background:var(--fd-onColor,#22c55e);box-shadow:0 0 8px var(--fd-onColor,#22c55e)}
.lamp.fault{background:var(--fd-faultColor,#ef4444);animation:blink 1s steps(2) infinite}
.txt{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@keyframes blink{0%{opacity:1}100%{opacity:.25}}`,
  ),
  template(
    'pump',
    'Pump',
    'process',
    'Centrifugal pump symbol with running, fault and speed.',
    {
      props: {
        label: { type: 'string', default: 'P-101', label: 'Label', translatable: true, group: 'content' },
        running: { type: 'boolean', default: false, label: 'Running', bindable: true, group: 'data' },
        fault: { type: 'boolean', default: false, label: 'Fault', bindable: true, group: 'data' },
        speed: { type: 'number', default: 0, label: 'Speed', unit: '%', bindable: true, group: 'data' },
        direction: { type: 'enum', options: ['right', 'left'], default: 'right', label: 'Direction', group: 'style' },
        showSpeed: { type: 'boolean', default: true, label: 'Show speed', group: 'content' },
      },
      styleProps: { runningColor: { type: 'color', default: '#22c55e', label: 'Running' }, stoppedColor: { type: 'color', default: '#94a3b8', label: 'Stopped' }, faultColor: { type: 'color', default: '#ef4444', label: 'Fault' } },
      events: [{ name: 'click' }],
      size: { width: 120, height: 130, minWidth: 48, minHeight: 56, resizable: true },
      sampleStates: { running: { running: true, speed: 75 }, stopped: { running: false, speed: 0 }, fault: { fault: true } },
      ai: { keywords: ['pump', 'bơm', 'motor pump', 'centrifugal'], description: 'Pump; bind running (bool), fault (bool), speed (number %).', usage: 'Use one instance per pump; set label to the equipment tag.' },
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
  ),
  template(
    'valve',
    'Valve',
    'process',
    'Two-way valve with open, closed and fault states.',
    {
      props: {
        label: { type: 'string', default: 'V-101', label: 'Label', translatable: true, group: 'content' },
        open: { type: 'boolean', default: false, label: 'Open', bindable: true, group: 'data' },
        fault: { type: 'boolean', default: false, label: 'Fault', bindable: true, group: 'data' },
        orientation: { type: 'enum', options: ['horizontal', 'vertical'], default: 'horizontal', label: 'Orientation', group: 'style' },
      },
      styleProps: { openColor: { type: 'color', default: '#22c55e', label: 'Open' }, closedColor: { type: 'color', default: '#94a3b8', label: 'Closed' }, faultColor: { type: 'color', default: '#ef4444', label: 'Fault' } },
      events: [{ name: 'click' }],
      size: { width: 90, height: 90, minWidth: 32, minHeight: 32, resizable: true },
      sampleStates: { open: { open: true }, closed: { open: false }, fault: { fault: true } },
      ai: { keywords: ['valve', 'van', 'shutoff'], description: 'Valve; bind open (bool) and fault (bool).' },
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
  ),
  template(
    'tank',
    'Tank',
    'process',
    'Vertical tank with animated level, thresholds and value.',
    {
      props: {
        label: { type: 'string', default: 'T-101', label: 'Label', translatable: true, group: 'content' },
        level: { type: 'number', default: 50, label: 'Level', bindable: true, group: 'data' },
        min: { type: 'number', default: 0, label: 'Min', group: 'data' },
        max: { type: 'number', default: 100, label: 'Max', group: 'data' },
        unit: { type: 'string', default: '%', label: 'Unit', group: 'content' },
        high: { type: 'number', default: 90, label: 'High alarm', group: 'data' },
        low: { type: 'number', default: 10, label: 'Low alarm', group: 'data' },
      },
      styleProps: { liquidColor: { type: 'color', default: '#0ea5e9', label: 'Liquid' }, alarmColor: { type: 'color', default: '#ef4444', label: 'Alarm' } },
      events: [{ name: 'click' }],
      size: { width: 140, height: 220, minWidth: 60, minHeight: 100, resizable: true },
      sampleStates: { normal: { level: 55 }, high: { level: 95 }, low: { level: 5 } },
      ai: { keywords: ['tank', 'bồn', 'bể', 'level', 'mức', 'silo'], description: 'Tank; bind level (number) between min and max.' },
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
  ),
  template(
    'pipe',
    'Pipe',
    'process',
    'Straight pipe segment with flow animation.',
    {
      props: {
        flowing: { type: 'boolean', default: false, label: 'Flowing', bindable: true, group: 'data' },
        orientation: { type: 'enum', options: ['horizontal', 'vertical'], default: 'horizontal', label: 'Orientation', group: 'style' },
        reverse: { type: 'boolean', default: false, label: 'Reverse flow', group: 'style' },
      },
      styleProps: { color: { type: 'color', default: '#64748b', label: 'Pipe' }, flowColor: { type: 'color', default: '#38bdf8', label: 'Flow' } },
      events: [],
      size: { width: 200, height: 24, minWidth: 8, minHeight: 8, resizable: true },
      sampleStates: { flowing: { flowing: true }, idle: { flowing: false } },
      ai: { keywords: ['pipe', 'đường ống', 'ống', 'line', 'flow'], description: 'Pipe segment; bind flowing (bool). Use vertical orientation for risers.' },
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
  ),
  template(
    'gauge',
    'Gauge',
    'display',
    'Radial gauge with value and unit.',
    {
      props: {
        label: { type: 'string', default: 'Pressure', label: 'Label', translatable: true, group: 'content' },
        value: { type: 'number', default: 0, label: 'Value', bindable: true, group: 'data' },
        min: { type: 'number', default: 0, label: 'Min', group: 'data' },
        max: { type: 'number', default: 100, label: 'Max', group: 'data' },
        unit: { type: 'string', default: '', label: 'Unit', group: 'content' },
        decimals: { type: 'number', default: 1, min: 0, max: 6, label: 'Decimals', group: 'content' },
      },
      styleProps: { arcColor: { type: 'color', default: '#0ea5e9', label: 'Arc' }, trackColor: { type: 'color', default: '#e2e8f0', label: 'Track' } },
      events: [{ name: 'click' }],
      size: { width: 180, height: 150, minWidth: 80, minHeight: 70, resizable: true },
      sampleStates: { low: { value: 12 }, mid: { value: 50 }, high: { value: 96 } },
      ai: { keywords: ['gauge', 'đồng hồ', 'dial', 'meter', 'áp suất', 'pressure'], description: 'Radial gauge; bind value (number) within min..max.' },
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
  ),
  template(
    'button',
    'Button',
    'controls',
    'Push button that emits click (attach navigate, popup or write actions).',
    {
      props: {
        label: { type: 'string', default: 'Button', label: 'Label', translatable: true, group: 'content' },
        active: { type: 'boolean', default: false, label: 'Active', bindable: true, group: 'data' },
        disabled: { type: 'boolean', default: false, label: 'Disabled', bindable: true, group: 'behavior' },
      },
      styleProps: { background: { type: 'color', default: '#2563eb', label: 'Background' }, color: { type: 'color', default: '#ffffff', label: 'Text' }, activeBackground: { type: 'color', default: '#16a34a', label: 'Active background' } },
      events: [{ name: 'click' }],
      size: { width: 140, height: 44, minWidth: 40, minHeight: 24, resizable: true },
      sampleStates: { idle: { active: false }, active: { active: true }, disabled: { disabled: true } },
      ai: { keywords: ['button', 'nút', 'start', 'stop', 'command'], description: 'Button; add a click action (navigate, openPopup or writeTag).' },
    },
    `<button type="button" class="b" fd-event="click" fd-class-active="props.active" fd-class-off="props.disabled" aria-pressed="{{ props.active }}">{{ props.label }}</button>`,
    `.b{width:100%;height:100%;border:0;border-radius:10px;background:var(--fd-background,#2563eb);color:var(--fd-color,#fff);font:inherit;font-weight:600;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.2)}
.b:hover{filter:brightness(1.08)}.b:active{transform:translateY(1px)}
.b.active{background:var(--fd-activeBackground,#16a34a)}
.b.off{opacity:.5;cursor:not-allowed;pointer-events:none}`,
  ),
  template(
    'toggle',
    'Toggle',
    'controls',
    'On/off switch; use a writeTag toggle action on click.',
    {
      props: {
        on: { type: 'boolean', default: false, label: 'On', bindable: true, group: 'data' },
        label: { type: 'string', default: 'Auto', label: 'Label', translatable: true, group: 'content' },
      },
      styleProps: { onColor: { type: 'color', default: '#22c55e', label: 'On' }, offColor: { type: 'color', default: '#94a3b8', label: 'Off' } },
      events: [{ name: 'click' }],
      size: { width: 140, height: 36, minWidth: 48, minHeight: 24, resizable: true },
      sampleStates: { on: { on: true }, off: { on: false } },
      ai: { keywords: ['toggle', 'switch', 'công tắc', 'bật tắt', 'auto manual'], description: 'Switch showing a boolean; click action writeTag mode toggle.' },
    },
    `<div class="tg" fd-event="click" role="switch" aria-checked="{{ props.on }}" fd-class-on="props.on"><span class="track"><span class="knob"></span></span><span>{{ props.label }}</span></div>${QUALITY_BADGE}`,
    `.tg{width:100%;height:100%;display:flex;align-items:center;gap:8px;cursor:pointer;font-size:14px}
.track{width:40px;height:22px;flex:none;border-radius:9999px;background:var(--fd-offColor,#94a3b8);position:relative;transition:background .2s}
.knob{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:9999px;background:#fff;transition:left .2s}
.tg.on .track{background:var(--fd-onColor,#22c55e)}.tg.on .knob{left:21px}`,
  ),
  template(
    'image',
    'Image',
    'basic',
    'Image from a project asset or upload.',
    {
      props: {
        src: { type: 'string', default: '', label: 'Image', bindable: true, group: 'content' },
        alt: { type: 'string', default: '', label: 'Alternative text', translatable: true, group: 'content' },
        fit: { type: 'enum', options: ['contain', 'cover', 'fill'], default: 'contain', label: 'Fit', group: 'style' },
      },
      events: [{ name: 'click' }],
      size: { width: 200, height: 150, minWidth: 8, minHeight: 8, resizable: true },
      ai: { keywords: ['image', 'ảnh', 'hình', 'picture', 'logo'], description: 'Image; src must be asset:<id> or an /uploads/ URL.' },
    },
    `<div class="im" fd-event="click"><img fd-if="props.src" src="{{ props.src }}" alt="{{ props.alt }}" fd-class-cover="props.fit == 'cover'" fd-class-fill="props.fit == 'fill'"/><div fd-if="!props.src" class="ph">IMG</div></div>`,
    `.im{width:100%;height:100%}.im img{width:100%;height:100%;object-fit:contain;display:block}.im img.cover{object-fit:cover}.im img.fill{object-fit:fill}
.ph{width:100%;height:100%;display:flex;align-items:center;justify-content:center;border:1px dashed #94a3b8;color:#94a3b8;font-size:12px}`,
  ),
  template(
    'trend',
    'Trend chart',
    'charts',
    'Live line chart of a bound value (client-side history).',
    {
      props: {
        label: { type: 'string', default: 'Trend', label: 'Label', translatable: true, group: 'content' },
        value: { type: 'number', default: 0, label: 'Value', bindable: true, group: 'data' },
        min: { type: 'number', default: 0, label: 'Min', group: 'data' },
        max: { type: 'number', default: 100, label: 'Max', group: 'data' },
        points: { type: 'number', default: 120, min: 10, max: 600, label: 'Points', group: 'data' },
      },
      styleProps: { lineColor: { type: 'color', default: '#0ea5e9', label: 'Line' } },
      events: [],
      size: { width: 420, height: 220, minWidth: 160, minHeight: 100, resizable: true },
      ai: { keywords: ['chart', 'trend', 'biểu đồ', 'đồ thị', 'line chart', 'history'], description: 'Live trend; bind value (number). History is kept only while the screen is open (not a historian).' },
    },
    `<div class="tr"><div class="h">{{ props.label }}</div><fd-chart class="c" value="{{ props.value }}" min="{{ props.min }}" max="{{ props.max }}" points="{{ props.points }}" color="var(--fd-lineColor, #0ea5e9)"/></div>${QUALITY_BADGE}`,
    `.tr{width:100%;height:100%;display:flex;flex-direction:column;gap:4px}.h{font-size:12px;font-weight:600}.c{flex:1;min-height:0}`,
  ),
  template(
    'table',
    'Data table',
    'data',
    'Table of rows from a bound array or JSON value.',
    {
      props: {
        rows: { type: 'json', default: [], label: 'Rows', bindable: true, group: 'data' },
        columns: { type: 'string', default: 'Name:name,Value:value', label: 'Columns (Label:key,…)', group: 'content' },
      },
      events: [],
      size: { width: 420, height: 200, minWidth: 120, minHeight: 60, resizable: true },
      sampleStates: { filled: { rows: [{ name: 'A', value: 1 }, { name: 'B', value: 2 }] } },
      ai: { keywords: ['table', 'bảng', 'list', 'grid data'], description: 'Table; columns as "Label:key,…", rows bound to an array tag or json.' },
    },
    `<div class="tb"><fd-table rows="{{ props.rows }}" columns="{{ props.columns }}"/></div>`,
    `.tb{width:100%;height:100%;overflow:auto;font-size:13px}`,
  ),
  template(
    'numeric-input',
    'Numeric input',
    'controls',
    'Number entry that writes through a write/readwrite binding of "value".',
    {
      props: {
        label: { type: 'string', default: 'Setpoint', label: 'Label', translatable: true, group: 'content' },
        value: { type: 'number', default: 0, label: 'Value', bindable: true, group: 'data' },
        min: { type: 'number', default: 0, label: 'Min', group: 'data' },
        max: { type: 'number', default: 100, label: 'Max', group: 'data' },
        step: { type: 'number', default: 1, label: 'Step', group: 'data' },
        unit: { type: 'string', default: '', label: 'Unit', group: 'content' },
      },
      events: [{ name: 'change', valueType: 'number', writesProp: 'value' }],
      size: { width: 200, height: 64, minWidth: 100, minHeight: 40, resizable: true },
      ai: { keywords: ['input', 'setpoint', 'nhập', 'đặt', 'numeric'], description: 'Setpoint entry; bind "value" with mode readwrite to write the tag on change.' },
    },
    `<label class="ni"><span class="l">{{ props.label }} <small fd-if="props.unit">({{ props.unit }})</small></span><fd-input kind="number" value="{{ props.value }}" min="{{ props.min }}" max="{{ props.max }}" step="{{ props.step }}" event="change"/></label>${QUALITY_BADGE}`,
    `.ni{width:100%;height:100%;display:flex;flex-direction:column;gap:4px;font-size:12px}.l small{opacity:.7}`,
  ),
  template(
    'icon',
    'Icon',
    'basic',
    'Simple status icon.',
    {
      props: {
        name: { type: 'enum', options: ['info', 'warning', 'alarm', 'check', 'power'], default: 'info', label: 'Icon', group: 'content' },
      },
      styleProps: { color: { type: 'color', default: 'currentColor', label: 'Color' } },
      events: [{ name: 'click' }],
      size: { width: 40, height: 40, minWidth: 12, minHeight: 12, resizable: true },
      ai: { keywords: ['icon', 'biểu tượng', 'warning', 'alarm', 'info'], description: 'Icon from a small built-in set.' },
    },
    `<svg viewBox="0 0 24 24" class="ic" fd-event="click" role="img" aria-label="{{ props.name }}">
  <g fd-if="props.name == 'info'"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></g>
  <g fd-if="props.name == 'warning'"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></g>
  <g fd-if="props.name == 'alarm'"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></g>
  <g fd-if="props.name == 'check'"><path d="M20 6 9 17l-5-5"/></g>
  <g fd-if="props.name == 'power'"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/></g>
</svg>`,
    `.ic{width:100%;height:100%;fill:none;stroke:var(--fd-color,currentColor);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}`,
  ),
];

/* Composite built-in: shows the composite mechanism (public props → internal props). */
const PUMP_STATION_NODES: Record<string, DocNode> = {
  root: {
    id: 'root',
    name: 'Pump station',
    type: 'container',
    layout: { mode: 'flex', direction: 'column', gap: 6, padding: 10, align: 'stretch' },
    style: { background: 'rgba(148,163,184,0.12)', borderRadius: 12, borderColor: 'rgba(148,163,184,0.5)', borderWidth: 1, borderStyle: 'solid' },
    children: ['pump', 'speed'],
    placement: { kind: 'free', x: 0, y: 0 },
    size: { width: { mode: 'fill' }, height: { mode: 'fill' } },
  },
  pump: {
    id: 'pump',
    name: 'Pump',
    type: 'component',
    component: { id: 'builtin:pump', version: 1 },
    props: { showSpeed: false },
    placement: { kind: 'flex', grow: 1 },
    size: { width: { mode: 'fill' }, height: { mode: 'fill' } },
  },
  speed: {
    id: 'speed',
    name: 'Speed',
    type: 'component',
    component: { id: 'builtin:metric', version: 1 },
    props: { label: 'Speed', unit: '%', decimals: 0 },
    placement: { kind: 'flex' },
    size: { width: { mode: 'fill' }, height: { mode: 'fixed', value: 64 } },
  },
};

const COMPOSITE_BUILTINS: ComponentVersionRecord[] = [
  {
    definitionId: 'builtin:pump-station',
    version: 1,
    status: 'PUBLISHED',
    key: 'pump-station',
    name: 'Pump station',
    category: 'process',
    description: 'Card with a pump symbol and its speed (composite component).',
    source: {
      kind: 'composite',
      manifest: {
        props: {
          label: { type: 'string', default: 'P-101', label: 'Label', translatable: true },
          running: { type: 'boolean', default: false, label: 'Running', bindable: true },
          fault: { type: 'boolean', default: false, label: 'Fault', bindable: true },
          speed: { type: 'number', default: 0, label: 'Speed', bindable: true },
        },
        events: [{ name: 'click' }],
        size: { width: 160, height: 220, minWidth: 120, minHeight: 160, resizable: true },
        ai: { keywords: ['pump station', 'trạm bơm', 'pump card'], description: 'Pump with speed tile in a card; bind running, fault, speed.' },
      },
      exposes: {
        label: [{ node: 'pump', prop: 'label' }],
        running: [{ node: 'pump', prop: 'running' }],
        fault: [{ node: 'pump', prop: 'fault' }],
        speed: [
          { node: 'pump', prop: 'speed' },
          { node: 'speed', prop: 'value' },
        ],
      },
      rootId: 'root',
      nodes: PUMP_STATION_NODES,
    },
  },
];

/* Legacy native widgets: the React widgets of the previous editor, used by converted screens. */
export const LEGACY_NATIVE_TYPES = [
  'HTML', 'TEXT', 'BUTTON', 'PUSH_BUTTON', 'IMAGE', 'IMAGE_CHANGER', 'RECTANGLE', 'ELLIPSE', 'TRIANGLE', 'LINE', 'INDICATOR', 'LED',
  'GAUGE', 'CHART', 'LANGUAGE_SELECTOR', 'OPC_UA_DASHBOARD', 'NUMERIC_VALUE', 'ICON', 'PROGRESS_BAR', 'DATETIME',
  'DURATION_DISPLAY', 'LINEAR_GAUGE', 'QUALITY_DISPLAY', 'TEXT_INPUT', 'SELECT', 'RADIO', 'RADIO_GROUP', 'CHECKBOX', 'CHECKBOX_GROUP', 'ROCKER_BUTTON',
  'SWITCH', 'TOGGLE_BUTTON', 'NUMERIC_INPUT', 'SLIDER', 'NAVIGATION_BUTTON', 'POPUP_BUTTON', 'ALARM_LIST', 'ALARM_INFO',
  'TAG_TABLE', 'DATA_TABLE', 'REALTIME_TREND', 'AREA_CHART', 'PIE_CHART', 'DONUT_CHART', 'SCATTER_CHART', 'MOTOR', 'PUMP', 'VALVE', 'CONVEYOR', 'FAN', 'SENSOR', 'HEATER', 'CIRCUIT_BREAKER',
  'TANK', 'PIPE', 'UNKNOWN',
] as const;

const LEGACY_INPUT_TYPES = new Set(['TEXT_INPUT', 'SELECT', 'RADIO', 'RADIO_GROUP', 'CHECKBOX', 'CHECKBOX_GROUP', 'SWITCH', 'TOGGLE_BUTTON', 'NUMERIC_INPUT', 'SLIDER', 'ROCKER_BUTTON']);

const LEGACY_BINDABLE = ['value', 'text', 'state', 'color', 'active', 'src', 'opacity', 'series', 'label', 'level', 'items'];

function legacyRecord(type: string): ComponentVersionRecord {
  const manifest: ComponentManifest = {
    props: Object.fromEntries(LEGACY_BINDABLE.map((name) => [name, { type: 'json' as const, bindable: true }])),
    additionalProps: true,
    events: LEGACY_INPUT_TYPES.has(type) ? [{ name: 'click' }, { name: 'change', writesProp: 'value' }] : [{ name: 'click' }],
    size: { width: 160, height: 80, minWidth: 1, minHeight: 1, resizable: true },
    ai: { keywords: [type.toLowerCase()], description: `Legacy ${type} widget kept from converted screens. Prefer the new built-in components for new designs.` },
  };
  return {
    definitionId: `builtin:legacy.${type}`,
    version: 1,
    status: 'PUBLISHED',
    key: `legacy.${type.toLowerCase()}`,
    name: `${type} (legacy)`,
    category: 'legacy',
    description: `Previous-editor ${type} widget.`,
    source: { kind: 'native', manifest, nativeType: type },
  };
}

export const BUILTIN_COMPONENTS: readonly ComponentVersionRecord[] = [
  ...TEMPLATE_BUILTINS,
  ...COMPOSITE_BUILTINS,
  ...LEGACY_NATIVE_TYPES.map(legacyRecord),
];

const BUILTIN_BY_KEY = new Map(BUILTIN_COMPONENTS.map((record) => [`${record.definitionId}@${record.version}`, record]));

export function isBuiltinId(id: string): boolean {
  return id.startsWith('builtin:');
}

export function builtinComponent(ref: ComponentRef): ComponentVersionRecord | undefined {
  return BUILTIN_BY_KEY.get(`${ref.id}@${ref.version}`);
}

export function legacyComponentRef(type: string): ComponentRef {
  const upper = type.trim().toUpperCase();
  const known = (LEGACY_NATIVE_TYPES as readonly string[]).includes(upper);
  return { id: `builtin:legacy.${known ? upper : 'UNKNOWN'}`, version: 1 };
}

/** Resolver over built-ins plus additional (project) records. */
export function createResolver(records: Iterable<ComponentVersionRecord> = []): ComponentResolver & { records: Map<string, ComponentVersionRecord> } {
  const map = new Map<string, ComponentVersionRecord>();
  for (const record of records) map.set(`${record.definitionId}@${record.version}`, record);
  const resolver = ((ref: ComponentRef) => builtinComponent(ref) ?? map.get(`${ref.id}@${ref.version}`)) as ComponentResolver & {
    records: Map<string, ComponentVersionRecord>;
  };
  resolver.records = map;
  return resolver;
}

export function builtinSource(id: string): ComponentSource | undefined {
  return builtinComponent({ id, version: 1 })?.source;
}
