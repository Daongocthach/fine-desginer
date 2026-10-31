/** Built-in template components: operator controls (button, toggle, numeric input). */
import { QUALITY_BADGE, template } from './builtin-template';
import type { ComponentVersionRecord } from './types';

export const BUTTON_BUILTIN: ComponentVersionRecord = template(
  'button',
  'Button',
  'controls',
  'Push button that emits click (attach navigate, popup or write actions).',
  {
    props: {
      label: {
        type: 'string',
        default: 'Button',
        label: 'Label',
        translatable: true,
        group: 'content',
      },
      active: {
        type: 'boolean',
        default: false,
        label: 'Active',
        bindable: true,
        group: 'data',
      },
      disabled: {
        type: 'boolean',
        default: false,
        label: 'Disabled',
        bindable: true,
        group: 'behavior',
      },
    },
    styleProps: {
      background: { type: 'color', default: '#2563eb', label: 'Background' },
      color: { type: 'color', default: '#ffffff', label: 'Text' },
      activeBackground: {
        type: 'color',
        default: '#16a34a',
        label: 'Active background',
      },
    },
    events: [{ name: 'click' }],
    size: {
      width: 140,
      height: 44,
      minWidth: 40,
      minHeight: 24,
      resizable: true,
    },
    sampleStates: {
      idle: { active: false },
      active: { active: true },
      disabled: { disabled: true },
    },
    ai: {
      keywords: ['button', 'nút', 'start', 'stop', 'command'],
      description:
        'Button; add a click action (navigate, openPopup or writeTag).',
    },
  },
  `<button type="button" class="b" fd-event="click" fd-class-active="props.active" fd-class-off="props.disabled" aria-pressed="{{ props.active }}">{{ props.label }}</button>`,
  `.b{width:100%;height:100%;border:0;border-radius:10px;background:var(--fd-background,#2563eb);color:var(--fd-color,#fff);font:inherit;font-weight:600;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.2)}
.b:hover{filter:brightness(1.08)}.b:active{transform:translateY(1px)}
.b.active{background:var(--fd-activeBackground,#16a34a)}
.b.off{opacity:.5;cursor:not-allowed;pointer-events:none}`,
);

export const TOGGLE_BUILTIN: ComponentVersionRecord = template(
  'toggle',
  'Toggle',
  'controls',
  'On/off switch; use a writeTag toggle action on click.',
  {
    props: {
      on: {
        type: 'boolean',
        default: false,
        label: 'On',
        bindable: true,
        group: 'data',
      },
      label: {
        type: 'string',
        default: 'Auto',
        label: 'Label',
        translatable: true,
        group: 'content',
      },
    },
    styleProps: {
      onColor: { type: 'color', default: '#22c55e', label: 'On' },
      offColor: { type: 'color', default: '#94a3b8', label: 'Off' },
    },
    events: [{ name: 'click' }],
    size: {
      width: 140,
      height: 36,
      minWidth: 48,
      minHeight: 24,
      resizable: true,
    },
    sampleStates: { on: { on: true }, off: { on: false } },
    ai: {
      keywords: ['toggle', 'switch', 'công tắc', 'bật tắt', 'auto manual'],
      description:
        'Switch showing a boolean; click action writeTag mode toggle.',
    },
  },
  `<div class="tg" fd-event="click" role="switch" aria-checked="{{ props.on }}" fd-class-on="props.on"><span class="track"><span class="knob"></span></span><span>{{ props.label }}</span></div>${QUALITY_BADGE}`,
  `.tg{width:100%;height:100%;display:flex;align-items:center;gap:8px;cursor:pointer;font-size:14px}
.track{width:40px;height:22px;flex:none;border-radius:9999px;background:var(--fd-offColor,#94a3b8);position:relative;transition:background .2s}
.knob{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:9999px;background:#fff;transition:left .2s}
.tg.on .track{background:var(--fd-onColor,#22c55e)}.tg.on .knob{left:21px}`,
);

export const NUMERIC_INPUT_BUILTIN: ComponentVersionRecord = template(
  'numeric-input',
  'Numeric input',
  'controls',
  'Number entry that writes through a write/readwrite binding of "value".',
  {
    props: {
      label: {
        type: 'string',
        default: 'Setpoint',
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
      step: { type: 'number', default: 1, label: 'Step', group: 'data' },
      unit: { type: 'string', default: '', label: 'Unit', group: 'content' },
    },
    events: [{ name: 'change', valueType: 'number', writesProp: 'value' }],
    size: {
      width: 200,
      height: 64,
      minWidth: 100,
      minHeight: 40,
      resizable: true,
    },
    ai: {
      keywords: ['input', 'setpoint', 'nhập', 'đặt', 'numeric'],
      description:
        'Setpoint entry; bind "value" with mode readwrite to write the tag on change.',
    },
  },
  `<label class="ni"><span class="l">{{ props.label }} <small fd-if="props.unit">({{ props.unit }})</small></span><fd-input kind="number" value="{{ props.value }}" min="{{ props.min }}" max="{{ props.max }}" step="{{ props.step }}" event="change"/></label>${QUALITY_BADGE}`,
  `.ni{width:100%;height:100%;display:flex;flex-direction:column;gap:4px;font-size:12px}.l small{opacity:.7}`,
);
