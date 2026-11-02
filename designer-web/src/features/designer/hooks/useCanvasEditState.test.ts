import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { DesignerWidget, Model3DCamera } from '@/features/widgets/types'
import type { DesignerActions } from '../stores/designer.store'
import { useCanvasEditState } from './useCanvasEditState'

const saved: Model3DCamera = { position: [3, 2, 3], target: [0, 0, 0] }

const model = {
  id: 'm1',
  type: 'MODEL_3D',
  x: 0,
  y: 0,
  width: 400,
  height: 300,
  rotation: 0,
  zIndex: 0,
  config: { modelUrl: '/uploads/m.glb', camera: saved },
  bindings: [],
} as DesignerWidget

function renderEditState() {
  const updateWidgetConfig = vi.fn()
  const actions = { updateWidgetConfig, endHistoryGroup: vi.fn() } as unknown as DesignerActions
  renderHook(() => useCanvasEditState([model], null, actions))
  return updateWidgetConfig
}

describe('useCanvasEditState 3D camera', () => {
  afterEach(() => useModel3DEditorStore.getState().clearPendingCamera())

  it('saves the view an orbit on the canvas ends on', () => {
    const updateWidgetConfig = renderEditState()
    const camera: Model3DCamera = { position: [5, 1, 0], target: [0, 0.5, 0] }

    act(() => useModel3DEditorStore.getState().changeCamera('m1', camera))

    expect(updateWidgetConfig).toHaveBeenCalledWith('m1', { camera })
    expect(useModel3DEditorStore.getState().pendingCamera).toBeNull()
  })

  it('leaves the config alone when the view did not change', () => {
    const updateWidgetConfig = renderEditState()

    act(() => useModel3DEditorStore.getState().changeCamera('m1', { ...saved }))

    expect(updateWidgetConfig).not.toHaveBeenCalled()
  })
})
