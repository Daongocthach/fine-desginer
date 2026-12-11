import { render, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget, Model3DObjectValues } from '../types'
import { boundTagIds, resolveWidgetBindingValues, sameBoundTagValues } from '../utils/binding-values.utils'
import { objectBoundValues } from '../utils/model-3d-objects.utils'
import type { Model3DViewportProps } from './model-3d/Model3DViewport'
import { WidgetRenderer } from './WidgetRenderer'

const viewportSpy = vi.fn<(props: Model3DViewportProps) => void>()

vi.mock('./model-3d/Model3DViewport', () => ({
  Model3DViewport: (props: Model3DViewportProps) => {
    viewportSpy(props)
    return <div data-testid="mock-model3d-viewport" />
  },
}))

const reading = (value: number | boolean | string, quality = 'Good') => ({
  datasourceId: 'ds1',
  value,
  quality,
  timestamp: '2026-01-01T00:00:00.000Z',
})

const widget: DesignerWidget = {
  id: 'w-model3d',
  type: 'MODEL_3D',
  name: 'Process line',
  x: 0,
  y: 0,
  width: 400,
  height: 300,
  rotation: 0,
  zIndex: 1,
  visible: true,
  config: {
    objects: [
      {
        id: 'o1',
        kind: 'model',
        url: '/uploads/tank.glb',
        format: 'glb',
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        size: [1, 1, 1],
        signals: [
          { key: 'level', part: 'Liquid', kind: 'level', pivot: [0, 0, 0], note: '' },
          { key: 'rotor', part: 'Rotor', kind: 'spin', axis: 'y', pivot: [0, 0, 0], note: '' },
          { key: 'red', part: 'RedLamp', kind: 'light', color: '#ef4444', pivot: [0, 0, 0], note: '' },
        ],
      },
      {
        id: 'o2',
        kind: 'model',
        url: '/uploads/valve.glb',
        format: 'glb',
        position: [2, 0, 0],
        rotation: [0, 0, 0],
        size: [1, 1, 1],
        signals: [{ key: 'customsig', part: 'Handle', kind: 'angle', axis: 'z', limits: [0, 90], pivot: [0, 0, 0], note: '' }],
      },
    ],
  },
  bindings: [
    { widgetId: 'w-model3d', tagId: 't-level', property: 'obj_o1_level', bindingType: 'READ', transform: { scale: 10 } },
    { widgetId: 'w-model3d', tagId: 't-rotor', property: 'obj_o1_rotor', bindingType: 'READ', transform: {} },
    { widgetId: 'w-model3d', tagId: 't-red', property: 'obj_o1_red', bindingType: 'READ', transform: {} },
    {
      widgetId: 'w-model3d',
      tagId: 't-state',
      property: 'obj_o1_color',
      bindingType: 'READ',
      transform: { rules: [{ op: '==', value: 1, result: '#22c55e' }] },
    },
    { widgetId: 'w-model3d', tagId: 't-custom', property: 'obj_o2_customsig', bindingType: 'READ', transform: {} },
  ],
  actions: [],
}

const snapshot: TagValueSnapshot = {
  't-level': reading(7.5),
  't-rotor': reading(true),
  't-red': reading(1),
  't-state': reading(1),
  't-custom': reading(45),
}

const expectedObjectValues: Record<string, Model3DObjectValues> = {
  o1: { color: '#22c55e', signals: { level: 75, rotor: true, red: 1 } },
  o2: { signals: { customsig: 45 } },
}

describe('MODEL_3D obj_<id>_<signalKey> bindings in runtime and simulator', () => {
  it('subscribes, detects changes and resolves arbitrary signal keys without filtering', () => {
    expect(boundTagIds([widget])).toEqual(['t-custom', 't-level', 't-red', 't-rotor', 't-state'])
    expect(sameBoundTagValues(widget, snapshot, snapshot)).toBe(true)
    expect(sameBoundTagValues(widget, snapshot, { ...snapshot, 't-custom': reading(90) })).toBe(false)

    const resolved = resolveWidgetBindingValues(widget, snapshot)
    expect(resolved).toEqual({
      obj_o1_level: 75,
      obj_o1_rotor: true,
      obj_o1_red: 1,
      obj_o1_color: '#22c55e',
      obj_o2_customsig: 45,
    })
    expect(objectBoundValues(resolved)).toEqual(expectedObjectValues)
  })

  it.each([
    { mode: 'runtime', runtime: true },
    { mode: 'designer simulator', runtime: false },
  ])('forwards resolved signal bindings to Model3DViewport in $mode', async ({ runtime }) => {
    viewportSpy.mockClear()
    render(<WidgetRenderer widget={widget} values={snapshot} runtime={runtime} />)
    await waitFor(() => expect(viewportSpy).toHaveBeenCalled())
    const lastCall = viewportSpy.mock.calls.at(-1)?.[0]
    expect(lastCall?.objectValues).toEqual(expectedObjectValues)
  })
})
