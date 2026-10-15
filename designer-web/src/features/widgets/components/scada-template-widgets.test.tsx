import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import { AlarmListWidget } from './DataWidgets'
import { IconWidget, NumericValueWidget } from './DashboardWidgets'
import { IndicatorWidget } from './IndicatorWidget'
import { NavigationButtonWidget } from './ControlWidgets'

function widget(
  type: string,
  config: Record<string, unknown> = {},
  bindings: DesignerWidget['bindings'] = [],
): DesignerWidget {
  return { id: 'w1', type, x: 0, y: 0, width: 240, height: 160, rotation: 0, zIndex: 0, config, bindings }
}

const good = (value: unknown) => ({ 'tag-1': { datasourceId: 'ds', value, quality: 'Good', timestamp: '' } })

describe('SCADA template widgets', () => {
  it.each(['template-water-tank', 'template-raw-water-basin'])(
    'keeps the title and level inside %s without the legacy footer',
    (symbol) => {
      const tank = widget('ICON', {
        iconSet: 'scada',
        symbol,
        label: 'Bồn nước sạch',
        scadaTankTitle: 'BỒN NƯỚC SẠCH',
        scadaLevel: 72,
        iconShowValue: true,
        iconShowStatus: true,
        iconDisplayValue: 72,
        unit: '%',
      })
      const { container } = render(<IconWidget widget={tank} />)
      expect(screen.getByRole('img')).toBeInTheDocument()
      expect(container.querySelector('[data-tank-level="72"]')).toBeInTheDocument()
      expect(screen.queryByText('Bồn nước sạch')).not.toBeInTheDocument()
      expect(container.querySelector('strong')).toBeNull()
      expect(container.querySelector('span')).toBeNull()
    },
  )

  it('KPI tile shows the sample value in the designer but a dash at runtime', () => {
    const tile = widget('NUMERIC_VALUE', {
      layout: 'tile',
      strictData: true,
      label: 'Lưu lượng',
      unit: 'm³/h',
      decimals: 1,
      sampleValue: 42.5,
    })
    const { rerender } = render(<NumericValueWidget widget={tile} />)
    expect(screen.getByText('42,5')).toBeInTheDocument()
    rerender(<NumericValueWidget widget={tile} runtime />)
    expect(screen.queryByText('42,5')).not.toBeInTheDocument()
    expect(screen.getByText('—')).toBeInTheDocument()
  })

  it('KPI tile shows a bound good reading', () => {
    const tile = widget('NUMERIC_VALUE', { layout: 'tile', strictData: true, decimals: 1, sampleValue: 1 }, [
      { property: 'value', tagId: 'tag-1' },
    ])
    render(<NumericValueWidget widget={tile} value={12.345} tagSnapshot={good(12.345)} runtime />)
    expect(screen.getByText('12,3')).toBeInTheDocument()
  })

  it('connection indicator never reads Online without a source at runtime', () => {
    const indicator = widget('INDICATOR', { layout: 'stacked', strictData: true, label: 'PLC', sampleValue: 1 })
    render(<IndicatorWidget widget={indicator} runtime />)
    expect(screen.queryByText('Online')).not.toBeInTheDocument()
    expect(screen.getByText('Chưa có dữ liệu')).toBeInTheDocument()
  })

  it('count bubbles use sample counts only outside the runtime', () => {
    const bell = widget('ICON', { icon: 'bell', sampleBadge: 3 })
    const { rerender } = render(<IconWidget widget={bell} />)
    expect(screen.getByText('3')).toBeInTheDocument()
    rerender(<IconWidget widget={bell} runtime />)
    expect(screen.queryByText('3')).not.toBeInTheDocument()
    rerender(<IconWidget widget={bell} values={{ badge: 5 }} runtime />)
    expect(screen.getByText('5')).toBeInTheDocument()

    const nav = widget('NAVIGATION_BUTTON', { text: 'Cảnh báo', sampleBadge: 3 })
    rerender(<NavigationButtonWidget widget={nav} runtime />)
    expect(screen.queryByText('3')).not.toBeInTheDocument()
  })

  it('alarm list shows template sample rows only outside the runtime, with severity colors', () => {
    const list = widget('ALARM_LIST', {
      showHeader: false,
      columns: [
        { key: 'message', label: 'Mô tả' },
        { key: 'level', label: 'Mức độ', width: 80 },
      ],
      columnRules: { level: [{ op: 'eq', value: 'Cao', background: '#fecaca' }] },
      sampleRows: [{ message: 'Quá tải', level: 'Cao' }],
    })
    const { rerender } = render(<AlarmListWidget widget={list} />)
    expect(screen.getByText('Quá tải')).toBeInTheDocument()
    expect(screen.getByText('Cao').closest('td')).toHaveStyle({ background: '#fecaca' })
    rerender(<AlarmListWidget widget={list} runtime />)
    expect(screen.queryByText('Quá tải')).not.toBeInTheDocument()
  })
})
