import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import type { DesignerWidget } from '@/features/widgets/types'
import { renderWithProviders } from '@/test/render'
import { RepeaterDesign } from './RepeaterDesign'

vi.mock('../InlineTagBinding', () => ({
  InlineTagBinding: ({ property }: { property: string }) => <div data-testid={`binding-${property}`} />,
}))
vi.mock('../DataTableSourceSection', () => ({
  DataTableSourceSection: () => <div data-testid="database-source" />,
}))

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.setPointerCapture ??= () => undefined
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

function repeater(config: DesignerWidget['config'] = {}): DesignerWidget {
  return { id: 'rep', type: 'REPEATER', x: 0, y: 0, width: 300, height: 200, rotation: 0, zIndex: 0, config }
}

function renderDesign(config: DesignerWidget['config'] = {}) {
  const onConfigChange = vi.fn()
  const widget = repeater(config)
  renderWithProviders(
    <RepeaterDesign
      widget={widget}
      widgets={[widget]}
      projectId="project-1"
      onChange={vi.fn()}
      onConfigChange={onConfigChange}
    />,
  )
  return { onConfigChange }
}

describe('RepeaterDesign', () => {
  it('binds the items tag for a JSON tag source', () => {
    renderDesign()
    expect(screen.getByTestId('binding-items')).toBeInTheDocument()
    expect(screen.queryByTestId('database-source')).not.toBeInTheDocument()
  })

  it('shows the database query of a database source', () => {
    renderDesign({ dataSource: 'database' })
    expect(screen.getByTestId('database-source')).toBeInTheDocument()
    expect(screen.queryByTestId('binding-items')).not.toBeInTheDocument()
  })

  it('saves the static items on blur and flags text that is not a JSON array', () => {
    const { onConfigChange } = renderDesign()
    const field = screen.getByLabelText('Mục tĩnh / mẫu (JSON)')
    fireEvent.change(field, { target: { value: '{"a":1}' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Không phải mảng JSON hợp lệ.')
    fireEvent.change(field, { target: { value: '[{"name":"A"}]' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    fireEvent.blur(field)
    expect(onConfigChange).toHaveBeenCalledWith({ sampleData: '[\n  {\n    "name": "A"\n  }\n]' })
  })

  it('shows the column count only for the grid layout', () => {
    renderDesign()
    expect(screen.queryByLabelText('Số cột')).not.toBeInTheDocument()
  })

  it('keeps the grid controls without explanatory placeholder text', () => {
    renderDesign({ direction: 'grid' })
    expect(screen.getByLabelText('Số cột')).toBeInTheDocument()
    expect(screen.queryByText(/\{\{field\}\}.*\{\{index\}\}/)).not.toBeInTheDocument()
  })

  it('formats existing samples and preserves nested values', () => {
    const items = [{ name: 'X1', projects: [{ name: 'Furnace', enabled: true }], count: 0 }]
    const { onConfigChange } = renderDesign({ sampleData: JSON.stringify(items) })
    const field = screen.getByLabelText('Mục tĩnh / mẫu (JSON)')
    expect(field).toHaveValue(JSON.stringify(items, null, 2))
    fireEvent.blur(field)
    expect(onConfigChange).toHaveBeenCalledWith({ sampleData: JSON.stringify(items, null, 2) })
  })

  it('preserves unfinished JSON on blur so it can be corrected', () => {
    const { onConfigChange } = renderDesign()
    const field = screen.getByLabelText('Mục tĩnh / mẫu (JSON)')
    fireEvent.change(field, { target: { value: '[{"name":' } })
    fireEvent.blur(field)
    expect(onConfigChange).toHaveBeenCalledWith({ sampleData: '[{"name":' })
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })
})
