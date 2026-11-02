import { fireEvent, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, Model3DPart } from '@/features/widgets/types'
import { uploadWidgetModel } from '../../utils/designer-model.utils'
import { Model3DDesign } from './Model3DDesign'

vi.mock('../../utils/designer-model.utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/designer-model.utils')>()),
  uploadWidgetModel: vi.fn(() => Promise.resolve()),
}))

// WebGL is not available in the test DOM: the viewport reports a one-part tree.
vi.mock('@/features/widgets/components/model-3d/Model3DViewport', () => ({
  Model3DViewport: ({ url, onPartsChange }: { url?: string; onPartsChange?: (parts: Model3DPart[]) => void }) => {
    useEffect(() => {
      onPartsChange?.([{ key: '0', name: 'Pump', isMesh: true, children: [] }])
      // Once per file, as the real viewport after loading (its callback prop changes every render).
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url])
    return <div data-testid="viewport">{url}</div>
  },
}))

const widget: DesignerWidget = {
  id: 'm1',
  type: 'MODEL_3D',
  x: 0,
  y: 0,
  width: 400,
  height: 300,
  rotation: 0,
  zIndex: 0,
  config: {},
  bindings: [],
}

function renderDesign() {
  renderWithProviders(
    <Model3DDesign
      widget={widget}
      projectId="p1"
      onChange={vi.fn()}
      onConfigChange={vi.fn()}
      layout={null}
      appearance={null}
      effects={null}
    />,
  )
  return document.querySelector<HTMLInputElement>('input[type="file"]')!
}

function pick(input: HTMLInputElement, name: string) {
  const file = new File(['solid pump'], name)
  fireEvent.change(input, { target: { files: [file] } })
  return file
}

describe('Model3DDesign upload', () => {
  beforeEach(() => {
    vi.mocked(uploadWidgetModel).mockClear()
    URL.createObjectURL = vi.fn(() => 'blob:model')
    URL.revokeObjectURL = vi.fn()
  })

  it('previews a mesh file and uploads it only when confirmed', async () => {
    const input = renderDesign()
    const file = pick(input, 'pump.stl')

    expect(await screen.findByTestId('viewport')).toHaveTextContent('blob:model')
    expect(await screen.findByText('1 chi tiết')).toBeInTheDocument()
    expect(uploadWidgetModel).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Tải lên' }))
    expect(uploadWidgetModel).toHaveBeenCalledWith(expect.objectContaining({ file, projectId: 'p1', widgetId: 'm1' }))
  })

  it('uploads nothing when the preview is cancelled', async () => {
    const input = renderDesign()
    pick(input, 'pump.glb')

    await screen.findByTestId('viewport')
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(uploadWidgetModel).not.toHaveBeenCalled()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:model')
  })

  it('uploads CAD files right away (the server converts them)', () => {
    const input = renderDesign()
    const file = pick(input, 'pump.step')

    expect(screen.queryByTestId('viewport')).not.toBeInTheDocument()
    expect(uploadWidgetModel).toHaveBeenCalledWith(expect.objectContaining({ file }))
  })
})
