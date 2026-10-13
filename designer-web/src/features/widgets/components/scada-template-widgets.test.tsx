import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import { AlarmListWidget } from './DataWidgets'
import { IconWidget, NumericValueWidget } from './DashboardWidgets'
import { IndustrialWidget, PipeWidget, TankWidget } from './IndustrialWidgets'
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

  it('3D tank draws no level and a dash without data at runtime', () => {
    const tank = widget('TANK', {
      appearance: '3d',
      shape: 'cylinder',
      strictData: true,
      sampleValue: 72,
      label: 'BỒN',
      code: 'LT-201',
    })
    render(<TankWidget widget={tank} runtime />)
    const drawing = screen.getByRole('img')
    expect(drawing.textContent).toContain('—')
    expect(drawing.textContent).not.toContain('72')
  })

  it('3D pump is never shown running without data', () => {
    const pump = widget('PUMP', { display: '3d', strictData: true, sampleValue: 'running' })
    render(<IndustrialWidget widget={pump} runtime />)
    expect(screen.getByRole('img').getAttribute('aria-label')).not.toMatch(/running/i)
  })

  it('pump badge shows a dash (with the full text as its name) without data', () => {
    const badge = widget('PUMP', { display: 'badge', strictData: true })
    render(<IndustrialWidget widget={badge} runtime />)
    expect(screen.getByText('—')).toHaveAccessibleName('Không có dữ liệu')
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

  it('3D pipe draws an arrow and flanges', () => {
    const { container } = render(
      <PipeWidget widget={widget('PIPE', { appearance: '3d', arrow: 'end', flanges: 'both', flowing: true })} />,
    )
    expect(container.querySelector('.hmi-pipe-flow')).not.toBeNull()
    expect(container.querySelectorAll('div.absolute').length).toBeGreaterThanOrEqual(4)
  })
})
