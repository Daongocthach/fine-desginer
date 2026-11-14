import type { ScadaFactoryItem } from '../types/scada-monitor.types'

/** Sample factory tree used until the sidebar is fed from the project's screens. Screen ids are unique across factories. */
export const SAMPLE_SCADA_FACTORIES: ScadaFactoryItem[] = [
  {
    id: 'x1',
    name: 'X1',
    screens: [
      { id: 'x1-furnace-w1', name: 'SCADA FURNACE W1' },
      { id: 'x1-cnc', name: 'SCADA CNC' },
      { id: 'x1-casting', name: 'SCADA CASTING' },
    ],
  },
  {
    id: 'x2',
    name: 'X2',
    screens: [
      { id: 'x2-duc', name: 'SCADA ĐÚC' },
      { id: 'x2-cnc', name: 'SCADA CNC' },
      { id: 'x2-casting', name: 'SCADA CASTING' },
    ],
  },
  {
    id: 'x3',
    name: 'X3',
    screens: [
      { id: 'x3-duc', name: 'SCADA ĐÚC' },
      { id: 'x3-cnc', name: 'SCADA CNC' },
      { id: 'x3-casting', name: 'SCADA CASTING' },
    ],
  },
  {
    id: 'x4',
    name: 'X4',
    screens: [
      { id: 'x4-duc', name: 'SCADA ĐÚC' },
      { id: 'x4-cnc', name: 'SCADA CNC' },
      { id: 'x4-casting', name: 'SCADA CASTING' },
    ],
  },
  {
    id: 'x5',
    name: 'X5',
    screens: [{ id: 'x5-duc', name: 'SCADA ĐÚC' }],
  },
]
