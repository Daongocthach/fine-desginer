import { describe, expect, it, vi } from 'vitest'
import type { DesignerWidget, ModelAsset } from '@/features/widgets/types'
import { modelFileProblem, modelWidgetAt, placeModelFiles } from './designer-model.utils'

vi.mock('@/common/components/ui/sonner', () => ({
  toast: { loading: vi.fn(() => 'toast'), success: vi.fn(), error: vi.fn() },
}))

const t = (key: string) => key

function widget(partial: Partial<DesignerWidget>): DesignerWidget {
  return {
    id: 'w',
    screenId: 's',
    type: 'MODEL_3D',
    name: 'Model',
    x: 100,
    y: 100,
    width: 200,
    height: 200,
    rotation: 0,
    zIndex: 1,
    visible: true,
    locked: false,
    config: {},
    bindings: [],
    actions: [],
    ...partial,
  } as DesignerWidget
}

function asset(name: string): ModelAsset {
  return {
    id: name,
    ref: `asset:${name}`,
    name,
    kind: 'MODEL3D',
    url: `/uploads/projects/p/assets/${name.replace(/\.\w+$/, '')}.glb`,
    mimeType: 'model/gltf-binary',
    size: 10,
    converted: name.endsWith('.stp'),
    createdAt: '2026-10-26T00:00:00Z',
  }
}

describe('modelFileProblem', () => {
  it('rejects unsupported files and accepts any size', () => {
    expect(modelFileProblem(new File(['x'], 'a.fbx'))).toBe('designer.model3d.unsupported')
    const big = new File(['x'], 'big.stp')
    Object.defineProperty(big, 'size', { value: 500 * 1024 * 1024 })
    expect(modelFileProblem(big)).toBeUndefined()
    expect(modelFileProblem(new File(['x'], 'ok.step'))).toBeUndefined()
  })
})

describe('modelWidgetAt', () => {
  it('finds the topmost unlocked MODEL_3D widget under the point', () => {
    const widgets = [widget({ id: 'a' }), widget({ id: 'b', x: 150 }), widget({ id: 'img', type: 'IMAGE', x: 150 })]
    expect(modelWidgetAt(widgets, { x: 160, y: 150 })?.id).toBe('b')
    expect(modelWidgetAt(widgets, { x: 120, y: 150 })?.id).toBe('a')
    expect(modelWidgetAt([widget({ locked: true })], { x: 150, y: 150 })).toBeUndefined()
    expect(modelWidgetAt(widgets, { x: 10, y: 10 })).toBeUndefined()
  })
})

describe('placeModelFiles', () => {
  const base = { projectId: 'p', screenId: 's', screenWidth: 1920, screenHeight: 1080, t }

  it('replaces the model of the widget a file is dropped on', async () => {
    const actions = { addWidgets: vi.fn(), updateWidgetConfig: vi.fn(), updateWidget: vi.fn() }
    const upload = vi.fn((_project: string, file: File) => Promise.resolve(asset(file.name)))
    await placeModelFiles({
      ...base,
      files: [new File(['x'], 'pump.stp')],
      dropPoint: { x: 150, y: 150 },
      widgets: [
        widget({
          id: 'target',
          bindings: [
            { property: 'part_0_1_color', tagId: 't1' },
            { property: 'visible', tagId: 't2' },
          ],
        }),
      ],
      actions,
      upload,
    })
    expect(upload).toHaveBeenCalledWith('p', expect.any(File), 'medium', expect.any(Function))
    expect(actions.updateWidgetConfig).toHaveBeenCalledWith(
      'target',
      expect.objectContaining({
        modelUrl: '/uploads/projects/p/assets/pump.glb',
        modelName: 'pump.stp',
        camera: undefined,
      }),
    )
    // Bindings of the old model's parts go; other bindings stay.
    expect(actions.updateWidget).toHaveBeenCalledWith('target', { bindings: [{ property: 'visible', tagId: 't2' }] })
    expect(actions.addWidgets).not.toHaveBeenCalled()
  })

  it('creates a centred MODEL_3D widget per file elsewhere, skipping failed uploads', async () => {
    const actions = { addWidgets: vi.fn(), updateWidgetConfig: vi.fn(), updateWidget: vi.fn() }
    const upload = vi.fn((_project: string, file: File) =>
      file.name === 'bad.glb' ? Promise.reject(new Error('invalid')) : Promise.resolve(asset(file.name)),
    )
    await placeModelFiles({
      ...base,
      files: [new File(['x'], 'line.glb'), new File(['x'], 'bad.glb')],
      dropPoint: { x: 960, y: 540 },
      widgets: [],
      actions,
      upload,
    })
    expect(actions.addWidgets).toHaveBeenCalledTimes(1)
    const [created] = actions.addWidgets.mock.calls[0][0]
    expect(actions.addWidgets.mock.calls[0][0]).toHaveLength(1)
    expect(created).toMatchObject({
      type: 'MODEL_3D',
      name: 'line.glb',
      x: 720,
      y: 360,
      width: 480,
      height: 360,
      config: { showGrid: true, allowOrbit: true, modelUrl: '/uploads/projects/p/assets/line.glb', modelFormat: 'glb' },
    })
  })
})
