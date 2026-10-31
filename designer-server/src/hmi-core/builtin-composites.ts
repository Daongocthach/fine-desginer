import type { ComponentVersionRecord, DocNode } from './types';

/* Composite built-in: shows the composite mechanism (public props → internal props). */
const PUMP_STATION_NODES: Record<string, DocNode> = {
  root: {
    id: 'root',
    name: 'Pump station',
    type: 'container',
    layout: {
      mode: 'flex',
      direction: 'column',
      gap: 6,
      padding: 10,
      align: 'stretch',
    },
    style: {
      background: 'rgba(148,163,184,0.12)',
      borderRadius: 12,
      borderColor: 'rgba(148,163,184,0.5)',
      borderWidth: 1,
      borderStyle: 'solid',
    },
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
export const COMPOSITE_BUILTINS: ComponentVersionRecord[] = [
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
          label: {
            type: 'string',
            default: 'P-101',
            label: 'Label',
            translatable: true,
          },
          running: {
            type: 'boolean',
            default: false,
            label: 'Running',
            bindable: true,
          },
          fault: {
            type: 'boolean',
            default: false,
            label: 'Fault',
            bindable: true,
          },
          speed: { type: 'number', default: 0, label: 'Speed', bindable: true },
        },
        events: [{ name: 'click' }],
        size: {
          width: 160,
          height: 220,
          minWidth: 120,
          minHeight: 160,
          resizable: true,
        },
        ai: {
          keywords: ['pump station', 'trạm bơm', 'pump card'],
          description:
            'Pump with speed tile in a card; bind running, fault, speed.',
        },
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
