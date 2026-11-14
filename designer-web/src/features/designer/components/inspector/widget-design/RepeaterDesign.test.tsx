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
    expect(onConfigChange).toHaveBeenCalledWith({ sampleData: '[{"name":"A"}]' })
  })

  it('shows the column count only for the grid layout', () => {
    renderDesign()
    expect(screen.queryByLabelText('Số cột')).not.toBeInTheDocument()
  })

  it('explains the item placeholders', () => {
    renderDesign({ direction: 'grid' })
    expect(screen.getByLabelText('Số cột')).toBeInTheDocument()
    expect(screen.getByText(/\{\{field\}\}.*\{\{index\}\}/)).toBeInTheDocument()
  })
})
