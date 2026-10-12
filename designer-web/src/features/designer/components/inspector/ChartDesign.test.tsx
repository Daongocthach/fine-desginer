import { fireEvent, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '@/features/widgets/types'
import { FOCUS_CHART_SERIES_EVENT } from '@/features/widgets/utils/chart-series.utils'
import {
  DesignerProvider,
  useDesignerActions,
  useDesignerStore,
  useDesignerStoreApi,
  type DesignerStoreApi,
} from '../../stores/designer.store'
import { WidgetDesignPanel } from './WidgetDesignPanel'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [], isLoading: false }),
  useProjectTagSummary: () => ({ data: undefined }),
}))

const chart: DesignerWidget = {
  id: 'c1',
  type: 'REALTIME_TREND',
  x: 0,
  y: 0,
  width: 400,
  height: 200,
  rotation: 0,
  zIndex: 0,
  config: {
    series: [
      { id: 's1', name: 'Nhiệt độ', color: '#2563eb' },
      { id: 's2', name: '', color: '#16a34a' },
    ],
  },
  bindings: [],
}

/** Design tab wired to a real designer store (undo groups as in `DesignerInspector`). */
function Harness() {
  const widget = useDesignerStore((state) => state.widgets[0])
  const actions = useDesignerActions()
  return (
    <>
      <button type="button" onClick={() => actions.undo()}>
        undo
      </button>
      <WidgetDesignPanel
        widget={widget}
        widgets={[widget]}
        onChange={(patch) => actions.updateWidget(widget.id, patch, { historyGroup: `widget:${Object.keys(patch)}` })}
        onConfigChange={(patch, options) =>
          actions.updateWidgetConfig(widget.id, patch, {
            historyGroup: options?.historyGroup ?? `config:${Object.keys(patch)}`,
          })
        }
      />
    </>
  )
}

function Grab({ onStore }: { onStore: (store: DesignerStoreApi) => void }) {
  const store = useDesignerStoreApi()
  useEffect(() => {
    onStore(store)
  }, [onStore, store])
  return null
}

function renderHarness(widget = chart) {
  const holder: { store?: DesignerStoreApi } = {}
  renderWithProviders(
    <DesignerProvider initial={{ widgets: [widget] }}>
      <Harness />
      <Grab
        onStore={(store) => {
          holder.store = store
        }}
      />
    </DesignerProvider>,
  )
  return () => holder.store!.getState().widgets[0]
}

const seriesOf = (widget: DesignerWidget) => widget.config.series as Array<{ id: string; name: string }>

describe('Chart design – series names', () => {
  it('clears a name completely and shows the default as placeholder', () => {
    const current = renderHarness()
    const name = screen.getByRole('textbox', { name: 'Tên chuỗi 1' })
    fireEvent.change(name, { target: { value: '' } })
    expect(name).toHaveValue('')
    expect(name).toHaveAttribute('placeholder', 'Chuỗi 1')
    expect(seriesOf(current())[0].name).toBe('')
  })

  it('undoes a typed name in one step and leaves the bindings alone', () => {
    const current = renderHarness()
    const name = screen.getByRole('textbox', { name: 'Tên chuỗi 2' })
    for (const value of ['Á', 'Áp', 'Áp s', 'Áp suất']) fireEvent.change(name, { target: { value } })
    expect(seriesOf(current())[1].name).toBe('Áp suất')
    expect(current().bindings).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'undo' }))
    expect(seriesOf(current())[1].name).toBe('')
  })

  it('adds the next series with Enter in the last name', () => {
    const current = renderHarness()
    const name = screen.getByRole('textbox', { name: 'Tên chuỗi 2' })
    fireEvent.change(name, { target: { value: 'Lưu lượng' } })
    fireEvent.keyDown(name, { key: 'Enter' })
    expect(seriesOf(current())).toHaveLength(3)
    expect(screen.getByRole('textbox', { name: 'Tên chuỗi 3' })).toHaveFocus()
  })

  it('reorders with Alt+arrow keys', () => {
    const current = renderHarness()
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Tên chuỗi 1' }), { key: 'ArrowDown', altKey: true })
    expect(seriesOf(current()).map((item) => item.id)).toEqual(['s2', 's1'])
  })

  it('highlights the series clicked in the canvas legend', () => {
    renderHarness()
    fireEvent(window, new CustomEvent(FOCUS_CHART_SERIES_EVENT, { detail: { widgetId: 'c1', seriesId: 's2' } }))
    const row = document.querySelector('[data-series-row="s2"]')
    expect(row?.className).toContain('ring-2')
  })
})

describe('Chart design – legend', () => {
  it('switches the legend on for one series and sets its position', () => {
    const one: DesignerWidget = { ...chart, config: { series: [{ id: 's1', name: 'A', color: '#2563eb' }] } }
    const current = renderHarness(one)
    const toggle = screen.getByRole('switch', { name: 'Hiển thị chú giải' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(screen.queryByRole('radiogroup', { name: 'Vị trí' })).not.toBeInTheDocument()
    fireEvent.click(toggle)
    expect(current().config.showLegend).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: 'Dưới' }))
    expect(current().config.legendPosition).toBe('bottom')
  })

  it('calls pie series slices', () => {
    renderHarness({
      ...chart,
      type: 'PIE_CHART',
      config: { series: [{ id: 'p1', name: '', color: '#2563eb', staticValue: 10 }] },
    })
    expect(screen.getByRole('textbox', { name: 'Tên lát 1' })).toHaveAttribute('placeholder', 'Lát 1')
    expect(screen.getByRole('button', { name: /Thêm lát/ })).toBeInTheDocument()
  })
})
