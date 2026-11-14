import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { DatabaseQueryResult } from '@/features/database-connections/types/database-connection.types'
import type { TagValueSnapshot } from '@/features/tags/types'
import { renderWithProviders } from '@/test/render'
import { DataTableSourceContext } from '../hooks/useDataTableRows'
import { RepeaterHostContext } from '../hooks/useRepeaterHost'
import type { DataTableSource, DesignerWidget, WidgetConfig } from '../types'
import { repeaterOwnerIds, repeaterTemplates } from '../utils/repeater.utils'
import { RuntimeWidgetCanvas } from './RuntimeWidgetCanvas'
import { WidgetRenderer } from './WidgetRenderer'

const ITEMS_TAG = '55555555-5555-4555-8555-555555555555'
const CONNECTION = '00000000-0000-4000-8000-0000000000c1'
const reading = (value: unknown) => ({ value, quality: 'Good', timestamp: 't', datasourceId: 'd' })

function repeater(config: WidgetConfig = {}, bound = true): DesignerWidget {
  return {
    id: 'rep',
    type: 'REPEATER',
    name: 'Pumps',
    x: 100,
    y: 50,
    width: 300,
    height: 200,
    rotation: 0,
    zIndex: 0,
    config: { itemWidth: 300, itemHeight: 40, gap: 0, ...config },
    bindings: bound ? [{ property: 'items', tagId: ITEMS_TAG, bindingType: 'READ' }] : undefined,
  }
}

const label: DesignerWidget = {
  id: 'label',
  type: 'TEXT',
  parentWidgetId: 'rep',
  x: 110,
  y: 55,
  width: 200,
  height: 30,
  rotation: 0,
  zIndex: 1,
  config: { text: '{{name}} #{{index}}' },
  actions: [{ event: 'CLICK', action: 'NAVIGATE_SCREEN', target: '{{screen}}' }],
}

const ITEMS = [
  { name: 'Pump A', screen: 'screen-a' },
  { name: 'Pump B', screen: 'screen-b' },
]
const snapshot = (value: unknown): TagValueSnapshot => ({ [ITEMS_TAG]: reading(value) })

function renderRuntime(widgets: DesignerWidget[], values: TagValueSnapshot, onNavigate = vi.fn()) {
  renderWithProviders(
    <RuntimeWidgetCanvas
      widgets={widgets}
      width={800}
      height={600}
      values={values}
      popupStack={[]}
      onClosePopup={() => undefined}
      onNavigate={onNavigate}
    />,
  )
  return { onNavigate }
}

describe('RepeaterWidget at runtime', () => {
  it('draws the template once per item of the bound JSON array, with item values', () => {
    renderRuntime([repeater(), label], snapshot(JSON.stringify(ITEMS)))
    expect(screen.getByText('Pump A #0')).toBeInTheDocument()
    expect(screen.getByText('Pump B #1')).toBeInTheDocument()
    // The template itself is not drawn by the screen canvas.
    expect(screen.queryByText('{{name}} #{{index}}')).not.toBeInTheDocument()
  })

  it('runs the actions of an item with its values', () => {
    const { onNavigate } = renderRuntime([repeater(), label], snapshot(ITEMS))
    fireEvent.click(screen.getByText('Pump B #1'))
    expect(onNavigate).toHaveBeenCalledWith('screen-b')
  })

  it('limits the items to maxItems and lays them out in rows', () => {
    const many = Array.from({ length: 5 }, (_, index) => ({ name: `P${index}` }))
    renderRuntime([repeater({ maxItems: 3 }), label], snapshot(many))
    expect(screen.getAllByText(/^P\d #\d$/)).toHaveLength(3)
    const area = document.querySelector('[data-repeater-items]')
    expect(area?.getAttribute('data-repeater-items')).toBe('3')
    expect((area?.firstElementChild as HTMLElement).style.height).toBe('120px')
  })

  it('shows the empty text when there is no item', () => {
    renderRuntime([repeater({ emptyText: 'Nothing to show' }), label], snapshot('[]'))
    expect(screen.getByText('Nothing to show')).toBeInTheDocument()
  })

  it('reports a bound value that is not a JSON array', () => {
    renderRuntime([repeater(), label], snapshot('{"name":"x"}'))
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('uses the static items when nothing is bound', () => {
    renderRuntime([repeater({ sampleData: '[{"name":"Static"}]' }, false), label], {})
    expect(screen.getByText('Static #0')).toBeInTheDocument()
  })

  it('loads the rows of its database query through the data table source', async () => {
    const result = {
      success: true,
      columns: [{ key: 'name', type: 'string' }],
      rows: [{ name: 'Row 1' }, { name: 'Row 2' }],
      rowCount: 2,
      truncated: false,
      durationMs: 1,
    } as unknown as DatabaseQueryResult
    const fetch = vi.fn().mockResolvedValue(result)
    const source: DataTableSource = { key: 'test', fetch }
    renderWithProviders(
      <DataTableSourceContext.Provider value={source}>
        <RuntimeWidgetCanvas
          widgets={[
            repeater({ dataSource: 'database', dataConnectionId: CONNECTION, dataQuery: 'SELECT name FROM t' }, false),
            label,
          ]}
          projectId="project-1"
          width={800}
          height={600}
          popupStack={[]}
          onClosePopup={() => undefined}
        />
      </DataTableSourceContext.Provider>,
    )
    expect(await screen.findByText('Row 2 #1')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      'project-1',
      expect.objectContaining({ widgetId: 'rep', connectionId: CONNECTION, query: 'SELECT name FROM t' }),
      expect.anything(),
    )
  })
})

describe('RepeaterWidget on the design canvas', () => {
  function renderDesign(widget: DesignerWidget, widgets: DesignerWidget[]) {
    const templates = repeaterTemplates(widgets, repeaterOwnerIds(widgets))
    return renderWithProviders(
      <RepeaterHostContext.Provider value={{ templateOf: (id) => templates.get(id) ?? [] }}>
        <WidgetRenderer widget={widget} />
      </RepeaterHostContext.Provider>,
    )
  }

  it('outlines the template cell and draws two faded copies with sample items', async () => {
    const widget = repeater({ sampleData: JSON.stringify([{ name: 'S0' }, { name: 'S1' }, { name: 'S2' }]) })
    renderDesign(widget, [widget, label])
    await waitFor(() => expect(document.querySelectorAll('[data-repeater-preview]')).toHaveLength(2))
    expect(document.querySelector('[data-repeater-template-cell]')).not.toBeNull()
    expect(screen.getByText('S1 #1')).toBeInTheDocument()
    expect(screen.getByText('S2 #2')).toBeInTheDocument()
    const copy = document.querySelector<HTMLElement>('[data-repeater-preview="1"]')
    expect(copy?.style.top).toBe('40px')
  })

  it('keeps the placeholders in the copies without sample items', () => {
    const widget = repeater()
    renderDesign(widget, [widget, label])
    expect(screen.getAllByText('{{name}} #{{index}}')).toHaveLength(2)
  })

  it('asks for template widgets when it has none', () => {
    const widget = repeater()
    renderDesign(widget, [widget])
    expect(screen.getByText('Kéo widget vào ô này để làm mẫu cho mỗi mục')).toBeInTheDocument()
  })
})
