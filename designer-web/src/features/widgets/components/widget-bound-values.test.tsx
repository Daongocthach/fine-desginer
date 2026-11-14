import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BINDABLE_PROPERTIES, DYNAMIC_PROPERTIES } from '@/features/designer/utils/binding.utils'
import type { TagValueSnapshot } from '@/features/tags/types'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetConfig } from '../types'
import { WidgetRenderer } from './WidgetRenderer'

const reading = (value: unknown) => ({ value, quality: 'Good', timestamp: 't', datasourceId: 'd' })

/** A widget whose `properties` are bound to the tags of the same name. */
function bound(type: string, properties: string[], config: WidgetConfig = {}): DesignerWidget {
  return {
    id: `${type}-1`,
    type,
    name: type,
    x: 0,
    y: 0,
    width: 160,
    height: 120,
    rotation: 0,
    zIndex: 0,
    config,
    bindings: properties.map((property) => ({ property, tagId: property, bindingType: 'READ' })),
  }
}

function snapshot(values: Record<string, unknown>): TagValueSnapshot {
  return Object.fromEntries(Object.entries(values).map(([tagId, value]) => [tagId, reading(value)]))
}

function render(widget: DesignerWidget, values: Record<string, unknown>, runtime = true) {
  return renderWithProviders(
    <WidgetRenderer
      widget={widget}
      values={snapshot(values)}
      runtime={runtime}
      onNavigate={() => undefined}
      onOpenPopup={() => undefined}
    />,
  )
}

/** Color of the device icon / text (ICON presentation). */
function deviceColor(container: HTMLElement) {
  const coloredEl = container.querySelector<HTMLElement>('[style*="color"]')
  if (coloredEl?.style.color) return coloredEl.style.color
  return (container.querySelector('svg')?.parentElement as HTMLElement)?.style.color
}

const RUNNING = 'rgb(34, 197, 94)'
const STOPPED = 'rgb(100, 116, 139)'
const ALARM = 'rgb(239, 68, 68)'

describe('device widgets read bound values', () => {
  it('MOTOR state 1 is running, 0 and "stopped" are stopped', () => {
    const motor = bound('MOTOR', ['state'], { label: 'Motor', state: 'running' })
    const running = render(motor, { state: 1 })
    expect(deviceColor(running.container)).toBe(RUNNING)
    expect(screen.getByText('Đang chạy')).toBeInTheDocument()
    running.unmount()

    for (const value of [0, 'stopped']) {
      const view = render(motor, { state: value })
      expect(deviceColor(view.container)).toBe(STOPPED)
      expect(screen.getByText('Đã dừng')).toBeInTheDocument()
      view.unmount()
    }
  })

  it('a bound alarm shows the alarm color and label', () => {
    const view = render(bound('MOTOR', ['state', 'alarm'], { label: 'Motor' }), { state: 1, alarm: true })
    expect(deviceColor(view.container)).toBe(ALARM)
    expect(screen.getByText('Báo động')).toBeInTheDocument()
  })

  it('an alarm state string puts the device in alarm', () => {
    const view = render(bound('PUMP', ['state'], { label: 'Pump' }), { state: 'Fault' })
    expect(deviceColor(view.container)).toBe(ALARM)
    expect(screen.getByText('Báo động')).toBeInTheDocument()
  })

  it('a bound running flag wins over the static state', () => {
    const view = render(bound('CONVEYOR', ['running'], { label: 'Belt', state: 'running' }), { running: false })
    expect(deviceColor(view.container)).toBe(STOPPED)
    expect(screen.getByText('Đã dừng')).toBeInTheDocument()
  })

  it('VALVE "open" and CIRCUIT_BREAKER "closed" are active', () => {
    const valve = render(bound('VALVE', ['state'], { label: 'Valve' }), { state: 'open' })
    expect(deviceColor(valve.container)).toBe(RUNNING)
    expect(screen.getByText('Mở')).toBeInTheDocument()
    valve.unmount()
    const breaker = render(bound('CIRCUIT_BREAKER', ['state'], { label: 'Breaker' }), { state: 'closed' })
    expect(deviceColor(breaker.container)).toBe(RUNNING)
    expect(screen.getByText('Đóng')).toBeInTheDocument()
    breaker.unmount()
    const open = render(bound('CIRCUIT_BREAKER', ['state'], { label: 'Breaker' }), { state: 'open' })
    expect(deviceColor(open.container)).toBe(STOPPED)
  })

  it('a bound color overrides the state colors', () => {
    const view = render(bound('FAN', ['state', 'color'], { label: 'Fan' }), { state: 1, color: '#123456' })
    expect(deviceColor(view.container)).toBe('rgb(18, 52, 86)')
  })
})

describe('TANK and PIPE read bound values', () => {
  it('fills by min/max, shows the level and the bound color', () => {
    // A saved TANK is now a template tank: its level and readout are drawn in the tank.
    const tank = bound('TANK', ['value', 'color'], { label: 'Tank A', min: 0, max: 200, fillColor: '#38bdf8' })
    const view = render(tank, { value: 50, color: '#ff0000' })
    expect(view.container.querySelector('[data-tank-level]')?.getAttribute('data-tank-level')).toBe('25')
    expect(view.container.querySelector('[data-tank-readout]')?.textContent).toBe('25 %')
    expect(view.container.querySelector('[data-tank-surface] path[fill="#ff0000"]')).not.toBeNull()
    view.unmount()
    const plain = render(bound('TANK', ['value'], { min: 0, max: 200, fillColor: '#00ff00' }), { value: 50 })
    expect(plain.container.querySelector('[data-tank-readout]')?.textContent).toBe('25 %')
    expect(plain.container.querySelector('[data-tank-surface] path[fill="#00ff00"]')).not.toBeNull()
  })

  it('shows 0 % when max is not above min', () => {
    const view = render(bound('TANK', ['value'], { min: 100, max: 100, decimals: 1 }), { value: 42 })
    expect(view.container.querySelector('[data-tank-readout]')?.textContent).toBe('0 %')
  })

  it('PIPE "0" is not flowing, 1 is flowing', () => {
    // A saved PIPE is drawn as a flexible pipe whose flow follows the bound `flowing`.
    const pipe = bound('PIPE', ['flowing'], { color: '#94a3b8' })
    const idle = render(pipe, { flowing: '0' })
    expect(idle.container.querySelector<SVGElement>('[data-pipe-shape="lr"]')!.dataset.flowing).toBe('false')
    idle.unmount()
    const flowing = render(pipe, { flowing: 1 })
    expect(flowing.container.querySelector<SVGElement>('[data-pipe-shape="lr"]')!.dataset.flowing).toBe('true')
  })
})

describe('display widgets read bound colors and decimals', () => {
  it('a saved LED converts to a status icon that follows the bound value', () => {
    const led = bound('LED', ['value'], { label: 'Run', colorOn: '#00ff00', colorOff: '#ff0000' })
    const on = render(led, { value: 1 })
    expect(deviceColor(on.container)).toBe('rgb(0, 255, 0)')
    on.unmount()
    const off = render(led, { value: 0 })
    expect(deviceColor(off.container)).toBe('rgb(255, 0, 0)')
  })

  it('a saved LINEAR_GAUGE converts to a progress bar showing the bound value', () => {
    render(bound('LINEAR_GAUGE', ['value'], { unit: '%', min: 0, max: 100 }), { value: 40 })
    expect(screen.getByText('40.00%', { exact: false })).toBeInTheDocument()
  })

  it('NUMERIC_VALUE uses the bound color', () => {
    render(bound('NUMERIC_VALUE', ['value', 'color'], { label: 'Speed' }), { value: 7, color: '#00ff00' })
    expect(screen.getByText('7,00').style.color).toBe('rgb(0, 255, 0)')
  })
})

describe('control widgets show bound values', () => {
  it('TOGGLE_BUTTON value 1 shows textOn', () => {
    render(bound('TOGGLE_BUTTON', ['value'], { textOn: 'Chạy', textOff: 'Dừng', value: false }), { value: 1 })
    expect(screen.getByRole('button', { name: 'Chạy' })).toBeInTheDocument()
  })

  it('SLIDER bound 70 moves the range and shows the label and limits', () => {
    render(bound('SLIDER', ['value'], { label: 'Tốc độ', min: 0, max: 100, value: 10 }), { value: 70 })
    const range = screen.getByRole('slider', { name: 'Tốc độ' }) as HTMLInputElement
    expect(range.value).toBe('70')
    expect(screen.getByText('Tốc độ')).toBeInTheDocument()
    expect(screen.getByText('100')).toBeInTheDocument()
  })

  it('CHECKBOX bound 1 is checked', () => {
    const view = render(bound('CHECKBOX', ['value'], { label: 'Auto' }), { value: 1 })
    expect(view.container.querySelector('path')).not.toBeNull()
    view.unmount()
    const off = render(bound('CHECKBOX', ['value'], { label: 'Auto' }), { value: 0 })
    expect(off.container.querySelector('path')).toBeNull()
  })

  it('SWITCH bound "on" is active', () => {
    render(bound('SWITCH', ['value'], { label: 'Bơm', textOn: 'BẬT', textOff: 'TẮT' }), { value: 'on' })
    expect(screen.getByText('BẬT')).toBeInTheDocument()
  })

  it('BUTTON bound text changes the label, bound disabled 1 disables it', () => {
    render(bound('BUTTON', ['text', 'disabled'], { text: 'Start' }), { text: 'Dừng', disabled: 1 })
    expect(screen.getByRole('button', { name: 'Dừng' })).toBeDisabled()
  })

  it.each([
    ['INPUT', { inputType: 'number' }],
    ['INPUT', { inputType: 'text' }],
    ['SELECT', {}],
  ])('%s %o fades when bound disabled', (type, config) => {
    const view = render(bound(type, ['disabled'], config), { disabled: 1 })
    expect(view.container.querySelector('.opacity-60')).not.toBeNull()
  })
})

/**
 * Two readings per property that must render differently. `value` uses 0/1 so it
 * fits numeric, boolean and text widgets alike.
 */
const SAMPLES: Record<string, [unknown, unknown]> = {
  value: [0, 1],
  state: ['off', 'on'],
  running: [0, 1],
  alarm: [0, 1],
  flowing: [0, 1],
  color: ['#ff0000', '#00ff00'],
  text: ['Một', 'Hai'],
  disabled: [0, 1],
  visible: [1, 0],
  series: [0, 1],
  src: ['/a.png', '/b.png'],
  url: ['https://a.example/', 'https://b.example/'],
  opacity: [0.2, 0.8],
  badge: ['3', '5'],
  valueBackground: ['#ff0000', '#00ff00'],
  status: ['normal', 'warning'],
  headerExtra: ['Extra A', 'Extra B'],
  value2: [10, 20],
  filterText: ['Line A', 'Line B'],
  rows: [[{ id: '1', message: 'Alert 1' }], [{ id: '2', message: 'Alert 2' }]],
  fill: ['#ff0000', '#00ff00'],
  stroke: ['#ff0000', '#00ff00'],
  strokeWidth: [2, 6],
  fillLevel: [20, 80],
  fillLevelColor: ['#ff0000', '#00ff00'],
  blink: [0, 1],
  moveX: [0, 40],
  moveY: [0, 40],
  rotate: [0, 90],
  scale: [1, 1.5],
}

/** Static config a type needs before a binding has something to change. */
const BASE_CONFIG: Record<string, WidgetConfig> = {
  IMAGE: {
    states: [
      { value: '0', src: '/zero.png' },
      { value: '1', src: '/one.png' },
    ],
  },
  HTML: { source: 'url' },
  // The filter text only changes which of the rows stays visible.
  TAG_TABLE: {
    columns: [{ id: 'name', label: 'Name', kind: 'text' }],
    rows: [
      { id: 'r1', cells: { name: { text: 'Line A' } } },
      { id: 'r2', cells: { name: { text: 'Line B' } } },
    ],
  },
  DATA_TABLE: {},
  NAVIGATION_BUTTON: { targetScreenId: 'screen-2' },
  POPUP_BUTTON: { targetScreenId: 'screen-2' },
  REALTIME_TREND: { lines: [{ label: 'In' }, { label: 'Out' }] },
  // The fill level color only shows with a level.
  RECTANGLE: { fillLevel: 50 },
  ELLIPSE: { fillLevel: 50 },
  TRIANGLE: { fillLevel: 50 },
}

/**
 * Bindable on purpose but read by a later feature (momentary button writes, FEAT-004).
 * SCREEN_CONTAINER.page shows another screen, so its output depends on that screen's
 * widgets: covered by ScreenContainerWidget.test.tsx. REPEATER.items repeats the repeater's child
 * widgets, which only a canvas provides: covered by RepeaterWidget.test.tsx.
 * HTTP_TABLE.filterText only filters rows loaded from an HTTP datasource: covered by HttpTableWidget.test.tsx.
 */
const NOT_READ_YET = new Set([
  'BUTTON.value',
  'PUSH_BUTTON.value',
  'SCREEN_CONTAINER.page',
  'HTTP_TABLE.filterText',
  'REPEATER.items',
])

describe('every bindable property changes the rendered output', () => {
  const cases = Object.entries(BINDABLE_PROPERTIES).flatMap(([type, properties]) =>
    properties.filter((property) => !NOT_READ_YET.has(`${type}.${property}`)).map((property) => [type, property]),
  )

  it.each(cases)('%s.%s', (type, property) => {
    const [first, second] = SAMPLES[property]
    // Scatter needs a complete X/Y pair to render a point.
    const coordinateProperties = type === 'SCATTER_CHART' ? ['series_1_x'] : []
    const coordinates = type === 'SCATTER_CHART' ? { series_1_x: 25 } : {}
    const widget = bound(type, [property, ...coordinateProperties], BASE_CONFIG[type])
    const before = render(widget, { ...coordinates, [property]: first })
    const html = before.container.innerHTML
    before.unmount()
    const after = render(widget, { ...coordinates, [property]: second })
    expect(after.container.innerHTML).not.toBe(html)
  })
})

describe('dynamic properties of every widget change the runtime output', () => {
  it.each(DYNAMIC_PROPERTIES.map((property) => [property]))('%s', (property) => {
    const [first, second] = SAMPLES[property]
    const widget = bound('TEXT', [property], { text: 'Pump' })
    const before = render(widget, { [property]: first })
    const html = before.container.innerHTML
    before.unmount()
    const after = render(widget, { [property]: second })
    expect(after.container.innerHTML).not.toBe(html)
  })
})
