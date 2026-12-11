import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { DesignerWidget, Model3DObject, WidgetConfig } from '@/features/widgets/types'
import { objectSelectionKey } from '@/features/widgets/utils/model-3d-objects.utils'
import { useModel3DEditing } from './useModel3DEditing'
import { useModel3DEditorShortcuts } from './useModel3DEditorShortcuts'
import { useModel3DPartCommands } from './useModel3DPartCommands'

function modelWidget(id: string, objects: Model3DObject[]): DesignerWidget {
  return {
    id,
    type: 'MODEL_3D',
    name: id,
    x: 0,
    y: 0,
    width: 300,
    height: 200,
    rotation: 0,
    zIndex: 0,
    config: { objects },
    bindings: [{ widgetId: id, tagId: 'tag-1', property: 'obj_o1_color', bindingType: 'READ', transform: {} }],
  }
}

const box: Model3DObject = {
  id: 'o1',
  kind: 'box',
  name: 'Crate',
  position: [1, 0.5, 0],
  rotation: [0, 0, 0],
  size: [1, 1, 1],
}

describe('useModel3DEditorShortcuts object copy/paste across 3D widgets', () => {
  afterEach(() => {
    useModel3DEditorStore.setState({ selection: null, clipboard: null, objectClipboard: null, isolated: null })
  })

  it('copies selected objects with Ctrl+C and pastes them into another 3D widget with Ctrl+V', () => {
    const onConfigA = vi.fn<(patch: WidgetConfig) => void>()
    const onBindingsA = vi.fn()
    const widgetA = modelWidget('w-a', [box])

    const hookA = renderHook(() => {
      const editing = useModel3DEditing(widgetA, 'p1', onConfigA, onBindingsA)
      const commands = useModel3DPartCommands(widgetA.id, editing, onConfigA)
      useModel3DEditorShortcuts(widgetA.id, editing, commands, vi.fn())
      return commands
    })

    act(() => {
      useModel3DEditorStore.getState().select(widgetA.id, objectSelectionKey('o1'))
    })
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true }))
    })
    expect(useModel3DEditorStore.getState().objectClipboard).toEqual([box])
    hookA.unmount()

    // Open a second 3D widget that already has an o1 object and nothing selected.
    const existingB: Model3DObject = {
      id: 'o1',
      kind: 'cylinder',
      position: [-2, 0.5, 0],
      rotation: [0, 0, 0],
      size: [1, 1, 1],
    }
    const onConfigB = vi.fn<(patch: WidgetConfig) => void>()
    const onBindingsB = vi.fn()
    const widgetB = modelWidget('w-b', [existingB])

    const hookB = renderHook(() => {
      const editing = useModel3DEditing(widgetB, 'p1', onConfigB, onBindingsB)
      const commands = useModel3DPartCommands(widgetB.id, editing, onConfigB)
      useModel3DEditorShortcuts(widgetB.id, editing, commands, vi.fn())
      return commands
    })

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true }))
    })

    expect(onConfigB).toHaveBeenCalledTimes(1)
    const pastedObjects = onConfigB.mock.calls[0][0].objects as Model3DObject[]
    expect(pastedObjects).toHaveLength(2)
    expect(pastedObjects[1]).toMatchObject({
      id: 'o2',
      kind: 'box',
      name: 'Crate',
      position: [2.25, 0.5, 0],
    })
    // Tag bindings are never copied on paste.
    expect(onBindingsB).not.toHaveBeenCalled()
    // Pasted object becomes the selection in the target widget.
    expect(useModel3DEditorStore.getState().selection).toMatchObject({
      widgetId: 'w-b',
      key: objectSelectionKey('o2'),
      keys: [objectSelectionKey('o2')],
    })
    hookB.unmount()
  })
})
