import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import { DateTimeWidget } from './DashboardWidgets'

function createDateTimeWidget(config: Record<string, unknown> = {}): DesignerWidget {
  return {
    id: 'dt-1',
    type: 'DATETIME',
    x: 10,
    y: 10,
    width: 220,
    height: 44,
    rotation: 0,
    zIndex: 1,
    config,
  }
}

describe('DateTimeWidget', () => {
  it('renders with custom fixed time and default format', () => {
    const widget = createDateTimeWidget({
      timeSource: 'custom',
      customTime: '2026-10-09T14:30:25',
    })
    render(<DateTimeWidget widget={widget} />)
    expect(screen.getByText('14:30:25 09/10/2026')).toBeInTheDocument()
  })

  it('renders with custom format preset', () => {
    const widget = createDateTimeWidget({
      timeSource: 'custom',
      customTime: '2026-10-09T14:30:25',
      format: 'YYYY-MM-DD HH:mm:ss',
    })
    render(<DateTimeWidget widget={widget} />)
    expect(screen.getByText('2026-10-09 14:30:25')).toBeInTheDocument()
  })

  it('renders with custom format pattern string', () => {
    const widget = createDateTimeWidget({
      timeSource: 'custom',
      customTime: '2026-10-09T14:30:25',
      format: 'custom',
      customFormat: 'DD/MM/YY - HH:mm',
    })
    render(<DateTimeWidget widget={widget} />)
    expect(screen.getByText('09/10/26 - 14:30')).toBeInTheDocument()
  })

  it('renders bound tag value when value prop is provided', () => {
    const widget = createDateTimeWidget({
      format: 'HH:mm:ss',
    })
    render(<DateTimeWidget widget={widget} value="2026-12-31T23:59:58" />)
    expect(screen.getByText('23:59:58')).toBeInTheDocument()
  })

  it('renders stacked layout with time and date', () => {
    const widget = createDateTimeWidget({
      timeSource: 'custom',
      customTime: '2026-10-09T14:30:25',
      layout: 'stacked',
    })
    render(<DateTimeWidget widget={widget} />)
    expect(screen.getByText('14:30:25')).toBeInTheDocument()
    expect(screen.getByText('09/10/2026')).toBeInTheDocument()
  })

  it('supports hiding the clock icon', () => {
    const widget = createDateTimeWidget({
      timeSource: 'custom',
      customTime: '2026-10-09T14:30:25',
      showIcon: false,
    })
    const { container } = render(<DateTimeWidget widget={widget} />)
    expect(container.querySelector('svg')).toBeNull()
  })

  it('applies text alignment classes', () => {
    const leftWidget = createDateTimeWidget({
      timeSource: 'custom',
      customTime: '2026-10-09T14:30:25',
      textAlign: 'left',
    })
    const { container: leftContainer } = render(<DateTimeWidget widget={leftWidget} />)
    expect(leftContainer.firstElementChild).toHaveClass('justify-start')

    const rightWidget = createDateTimeWidget({
      timeSource: 'custom',
      customTime: '2026-10-09T14:30:25',
      textAlign: 'right',
    })
    const { container: rightContainer } = render(<DateTimeWidget widget={rightWidget} />)
    expect(rightContainer.firstElementChild).toHaveClass('justify-end')
  })

  it('applies bold and custom styling', () => {
    const widget = createDateTimeWidget({
      timeSource: 'custom',
      customTime: '2026-10-09T14:30:25',
      bold: true,
      textColor: '#10b981',
      fontSize: 18,
    })
    const { container } = render(<DateTimeWidget widget={widget} />)
    const element = container.firstElementChild as HTMLElement
    expect(element).toHaveClass('font-bold')
    expect(element.style.color).toBe('rgb(16, 185, 129)')
    expect(element.style.fontSize).toBe('18px')
  })
})
