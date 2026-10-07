import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deferred, renderWithProviders } from '@/test/render'
import type { TagValueSnapshot } from '@/features/tags/types'
import { WRITE_SETTLE_MS } from '../hooks/useWidgetWrite'
import type { DesignerWidget, WidgetComponentProps } from '../types'
import { WidgetRenderer } from './WidgetRenderer'
import { WidgetWriteGuardProvider } from './WidgetWriteGuardProvider'
import { LiveDataStaleProvider } from '../hooks/useLiveDataStale'

// SWITCH renders a probe that shows the props of the write path (renderers call onValueChange in FEAT-004).
vi.mock('./widget-registry', async (importOriginal) => {
  const original = await importOriginal<typeof import('./widget-registry')>()
  const { createElement } = await import('react')
  function WriteProbe({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
    return createElement(
      'div',
      null,
      createElement('span', { 'data-testid': 'probe-value' }, String(value)),
      createElement('span', { 'data-testid': 'probe-pending' }, String(writePending)),
      createElement('span', { 'data-testid': 'probe-writable' }, String(Boolean(onValueChange))),
      createElement(
        'button',
        { type: 'button', onClick: () => void onValueChange?.(widget.config.nextValue) },
        'probe-write',
      ),
    )
  }
  return {
    ...original,
    getWidgetComponent: (type: string) => (type === 'SWITCH' ? WriteProbe : original.getWidgetComponent(type)),
  }
})

const reading = (value: unknown, quality = 'Good') => ({ value, quality, timestamp: String(value), datasourceId: 'd' })

function textWidget(config: Record<string, unknown>, bindings: DesignerWidget['bindings'] = []): DesignerWidget {
  return { id: 'w1', type: 'TEXT', x: 0, y: 0, width: 200, height: 40, rotation: 0, zIndex: 0, config, bindings }
}

const template = {
  version: 1,
  source: 'Nhiệt độ: {{temp | fixed:1}} °C\nÁp suất: {{p | fallback:"N/A"}}',
  variables: [
    { alias: 'temp', tagId: 'tag-temp' },
    { alias: 'p', tagId: 'tag-p' },
  ],
}

describe('WidgetRenderer text templates', () => {
  it('renders the resolved template and updates when any template tag changes', () => {
    const widget = textWidget({ text: 'old', textTemplate: template }, [{ property: 'text', tagId: 'tag-legacy' }])
    const values: TagValueSnapshot = { 'tag-temp': reading(28), 'tag-legacy': reading('legacy') }
    const { rerender, container } = renderWithProviders(<WidgetRenderer widget={widget} values={values} />)
    expect(container.textContent).toBe('Nhiệt độ: 28.0 °C\nÁp suất: N/A')
    rerender(<WidgetRenderer widget={widget} values={{ ...values, 'tag-p': reading(6.2) }} />)
    expect(container.textContent).toBe('Nhiệt độ: 28.0 °C\nÁp suất: 6.2')
  })

  it('keeps color bindings working with a template', () => {
    const widget = textWidget({ textTemplate: { ...template, source: 'Hi' } }, [{ property: 'color', tagId: 'tc' }])
    renderWithProviders(<WidgetRenderer widget={widget} values={{ tc: reading('rgb(255, 0, 0)') }} />)
    expect(screen.getByText('Hi')).toBeInTheDocument()
  })

  it('shows the text, not the color code, when only color is bound', () => {
    const widget = textWidget({ text: 'Trạng thái' }, [{ property: 'color', tagId: 'tc' }])
    const { container } = renderWithProviders(<WidgetRenderer widget={widget} values={{ tc: reading('#ef4444') }} />)
    expect(container.textContent).toBe('Trạng thái')
    expect(screen.getByText('Trạng thái')).toHaveStyle({ color: 'rgb(239, 68, 68)' })
  })

  it('renders broken templates safely and leaves legacy widgets unchanged', () => {
    const broken = textWidget({ textTemplate: { ...template, source: 'A {{temp | round}} B {{temp' } })
    const { container, unmount } = renderWithProviders(<WidgetRenderer widget={broken} values={{}} />)
    expect(container.textContent).toBe('A -- B --')
    unmount()
    const legacy = textWidget({ text: 'Static {{x}}' }, [{ property: 'text', tagId: 'tl' }])
    const view = renderWithProviders(<WidgetRenderer widget={legacy} values={{ tl: reading('Live') }} />)
    expect(view.container.textContent).toBe('Live')
  })
})

function widgetOf(
  type: string,
  config: Record<string, unknown>,
  bindings: DesignerWidget['bindings'] = [],
  actions: DesignerWidget['actions'] = [],
): DesignerWidget {
  return { id: 'w', type, x: 0, y: 0, width: 160, height: 120, rotation: 0, zIndex: 0, config, bindings, actions }
}

describe('WidgetRenderer effective config', () => {
  const writeAction = [
    { event: 'CLICK', action: 'WRITE_TAG', target: 'tw', config: { mode: 'set' as const, value: 1 } },
  ]

  it('blocks the click action when disabled is bound true', () => {
    const onWriteTag = vi.fn()
    const widget = widgetOf('BUTTON', { text: 'Start' }, [{ property: 'disabled', tagId: 'td' }], writeAction)
    renderWithProviders(
      <WidgetRenderer widget={widget} runtime values={{ td: reading(true) }} onWriteTag={onWriteTag} />,
    )
    const button = screen.getByRole('button', { name: 'Start' })
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(onWriteTag).not.toHaveBeenCalled()
  })

  it('runs the click action when disabled is bound false', () => {
    const onWriteTag = vi.fn()
    const widget = widgetOf('BUTTON', { text: 'Start' }, [{ property: 'disabled', tagId: 'td' }], writeAction)
    renderWithProviders(
      <WidgetRenderer widget={widget} runtime values={{ td: reading('off') }} onWriteTag={onWriteTag} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(onWriteTag).toHaveBeenCalledWith('tw', 1)
  })

  it('hides the widget at runtime when visible is bound false', () => {
    const widget = textWidget({ text: 'Alarm' }, [{ property: 'visible', tagId: 'tv' }])
    const { container } = renderWithProviders(<WidgetRenderer widget={widget} runtime values={{ tv: reading(0) }} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('fades the widget in the designer when visible is bound false', () => {
    const widget = textWidget({ text: 'Alarm' }, [{ property: 'visible', tagId: 'tv' }])
    const { container } = renderWithProviders(<WidgetRenderer widget={widget} values={{ tv: reading(false) }} />)
    const wrapper = container.querySelector('[data-bound-hidden="true"]')
    expect(wrapper).toHaveClass('opacity-40')
    expect(screen.getByText('Alarm')).toBeInTheDocument()
  })

  it('shows the widget when visible is bound true', () => {
    const widget = textWidget({ text: 'Alarm' }, [{ property: 'visible', tagId: 'tv' }])
    const { container } = renderWithProviders(<WidgetRenderer widget={widget} runtime values={{ tv: reading('1') }} />)
    expect(screen.getByText('Alarm')).toBeInTheDocument()
    expect(container.querySelector('[data-bound-hidden]')).toBeNull()
  })

  it('passes bound values to renderers that read config, and to the frame style', () => {
    const tank = widgetOf('TANK', {}, [
      { property: 'value', tagId: 'level' },
      { property: 'opacity', tagId: 'op' },
    ])
    const { container } = renderWithProviders(
      <WidgetRenderer widget={tank} values={{ level: reading(30), op: reading(0.5) }} />,
    )
    expect(container.querySelector('.transition-\\[height\\]')).toHaveStyle({ height: '30%' })
    expect(container.firstElementChild).toHaveStyle({ opacity: '0.5' })
  })
})

describe('WidgetRenderer control writes', () => {
  afterEach(() => vi.useRealTimers())

  const twoWay = (config?: Record<string, unknown>): DesignerWidget['bindings'] => [
    { property: 'value', tagId: 'tw', bindingType: 'TWO_WAY', ...(config ? { config } : {}) },
  ]
  const switchWidget = (
    config: Record<string, unknown> = {},
    bindings = twoWay(),
    actions: DesignerWidget['actions'] = [],
  ) => widgetOf('SWITCH', { nextValue: true, ...config }, bindings, actions)
  const probe = (id: string) => screen.getByTestId(`probe-${id}`).textContent

  it('writes the converted value and shows it while the write runs', async () => {
    const write = deferred<boolean>()
    const onWriteTag = vi.fn(() => write.promise)
    renderWithProviders(
      <WidgetRenderer widget={switchWidget()} runtime values={{ tw: reading(0) }} onWriteTag={onWriteTag} />,
    )
    expect(probe('value')).toBe('0')
    fireEvent.click(screen.getByRole('button', { name: 'probe-write' }))
    await waitFor(() => expect(onWriteTag).toHaveBeenCalledWith('tw', 1))
    expect(probe('value')).toBe('true')
    expect(probe('pending')).toBe('true')
    await act(async () => write.resolve(true))
    expect(probe('pending')).toBe('false')
    expect(probe('value')).toBe('true')
  })

  it('inverts the binding transform', async () => {
    const onWriteTag = vi.fn(() => Promise.resolve(true))
    const widget = switchWidget({ nextValue: 52 }, twoWay({ scale: 10, offset: 2 }))
    renderWithProviders(<WidgetRenderer widget={widget} runtime values={{ tw: reading(3) }} onWriteTag={onWriteTag} />)
    fireEvent.click(screen.getByRole('button', { name: 'probe-write' }))
    await waitFor(() => expect(onWriteTag).toHaveBeenCalledWith('tw', 5))
  })

  it('returns to the tag value when the write fails', async () => {
    const onWriteTag = vi.fn(() => Promise.resolve(false))
    renderWithProviders(
      <WidgetRenderer widget={switchWidget()} runtime values={{ tw: reading(false) }} onWriteTag={onWriteTag} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'probe-write' }))
    await waitFor(() => expect(onWriteTag).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(probe('value')).toBe('false'))
    expect(probe('pending')).toBe('false')
  })

  it('treats a rejected writer as a failed write', async () => {
    const onWriteTag = vi.fn(() => Promise.reject(new Error('down')))
    renderWithProviders(
      <WidgetRenderer widget={switchWidget()} runtime values={{ tw: reading(false) }} onWriteTag={onWriteTag} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'probe-write' }))
    await waitFor(() => expect(onWriteTag).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(probe('value')).toBe('false'))
  })

  it('keeps the written value until the snapshot changes', async () => {
    const onWriteTag = vi.fn(() => Promise.resolve(true))
    const widget = switchWidget()
    const { rerender } = renderWithProviders(
      <WidgetRenderer widget={widget} runtime values={{ tw: reading(false) }} onWriteTag={onWriteTag} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'probe-write' }))
    await waitFor(() => expect(probe('pending')).toBe('false'))
    expect(probe('value')).toBe('true')
    // Unrelated tags do not end the pending value.
    rerender(
      <WidgetRenderer
        widget={widget}
        runtime
        values={{ tw: reading(false), other: reading(1) }}
        onWriteTag={onWriteTag}
      />,
    )
    expect(probe('value')).toBe('true')
    rerender(
      <WidgetRenderer
        widget={widget}
        runtime
        values={{ tw: { ...reading(false), timestamp: 'next' } }}
        onWriteTag={onWriteTag}
      />,
    )
    expect(probe('value')).toBe('false')
  })

  it('drops the written value after the settle time without a new reading', async () => {
    vi.useFakeTimers()
    const onWriteTag = vi.fn(() => Promise.resolve(true))
    renderWithProviders(
      <WidgetRenderer widget={switchWidget()} runtime values={{ tw: reading(false) }} onWriteTag={onWriteTag} />,
    )
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'probe-write' }))
    })
    expect(onWriteTag).toHaveBeenCalledWith('tw', true)
    expect(probe('value')).toBe('true')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(WRITE_SETTLE_MS)
    })
    expect(probe('value')).toBe('false')
  })

  it('gives no write callback outside runtime, when disabled, for READ or rule bindings', () => {
    const cases = [
      { widget: switchWidget(), runtime: false },
      { widget: switchWidget({ disabled: true }), runtime: true },
      { widget: switchWidget({}, [{ property: 'value', tagId: 'tw', bindingType: 'READ' }]), runtime: true },
      { widget: switchWidget({}, twoWay({ rules: [{ op: '==', value: 1, result: 'On' }] })), runtime: true },
    ]
    for (const { widget, runtime } of cases) {
      const { unmount } = renderWithProviders(
        <WidgetRenderer widget={widget} runtime={runtime} values={{ tw: reading(0) }} onWriteTag={vi.fn()} />,
      )
      expect(probe('writable')).toBe('false')
      unmount()
    }
  })

  it('asks for confirmation when config.confirm is set', async () => {
    const onWriteTag = vi.fn(() => Promise.resolve(true))
    const widget = { ...switchWidget({ confirm: true }), name: 'Bơm 1' }
    renderWithProviders(
      <WidgetWriteGuardProvider>
        <WidgetRenderer widget={widget} runtime values={{ tw: reading(false) }} onWriteTag={onWriteTag} />
      </WidgetWriteGuardProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'probe-write' }))
    expect(await screen.findByText('Ghi giá trị true cho Bơm 1?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onWriteTag).not.toHaveBeenCalled()
    expect(probe('value')).toBe('false')

    fireEvent.click(screen.getByRole('button', { name: 'probe-write' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi' }))
    await waitFor(() => expect(onWriteTag).toHaveBeenCalledTimes(1))
    expect(onWriteTag).toHaveBeenCalledWith('tw', true)
  })

  it('replaces a click action that writes the same tag', async () => {
    const onWriteTag = vi.fn(() => Promise.resolve(true))
    const widget = switchWidget({}, twoWay(), [
      { event: 'CLICK', action: 'WRITE_TAG', target: 'tw', config: { mode: 'toggle' } },
    ])
    renderWithProviders(
      <WidgetRenderer widget={widget} runtime values={{ tw: reading(false) }} onWriteTag={onWriteTag} />,
    )
    expect(screen.queryByRole('button', { name: /thực hiện hành động/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'probe-write' }))
    await waitFor(() => expect(onWriteTag).toHaveBeenCalledTimes(1))
  })
})

describe('WidgetRenderer WRITE_TAG actions', () => {
  const button = (config: Record<string, unknown>) =>
    widgetOf('BUTTON', { text: 'Tăng' }, [], [{ event: 'CLICK', action: 'WRITE_TAG', target: 'tw', config }])

  it('does not write when an increment is already at max', () => {
    const onWriteTag = vi.fn()
    renderWithProviders(
      <WidgetRenderer
        widget={button({ mode: 'increment', value: 1, max: 10 })}
        runtime
        values={{ tw: reading(10) }}
        onWriteTag={onWriteTag}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Tăng' }))
    expect(onWriteTag).not.toHaveBeenCalled()
  })

  it('clamps an increment to max', () => {
    const onWriteTag = vi.fn()
    renderWithProviders(
      <WidgetRenderer
        widget={button({ mode: 'increment', value: 5, max: 10 })}
        runtime
        values={{ tw: reading(8) }}
        onWriteTag={onWriteTag}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Tăng' }))
    expect(onWriteTag).toHaveBeenCalledWith('tw', 10)
  })

  it('asks before writing when the action requires confirmation', async () => {
    const onWriteTag = vi.fn()
    renderWithProviders(
      <WidgetWriteGuardProvider>
        <WidgetRenderer
          widget={button({ mode: 'set', value: 1, confirm: true, confirmMessage: 'Khởi động máy?' })}
          runtime
          values={{}}
          onWriteTag={onWriteTag}
        />
      </WidgetWriteGuardProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Tăng' }))
    expect(await screen.findByText('Khởi động máy?')).toBeInTheDocument()
    expect(onWriteTag).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi' }))
    await waitFor(() => expect(onWriteTag).toHaveBeenCalledWith('tw', 1))
    expect(onWriteTag).toHaveBeenCalledTimes(1)
  })
})

describe('WidgetRenderer data quality indicator', () => {
  const boundWidget = (property = 'value') =>
    widgetOf('NUMERIC_INPUT', { value: 10 }, [{ property, tagId: 't1', bindingType: 'READ' }])

  it('does not render quality indicator when not in runtime', () => {
    const { container } = renderWithProviders(
      <WidgetRenderer widget={boundWidget()} runtime={false} values={{ t1: reading(10, 'BAD') }} />,
    )
    expect(container.querySelector('[data-quality]')).toBeNull()
  })

  it('marks bad quality with outline and alert icon at runtime', () => {
    const { container } = renderWithProviders(
      <WidgetRenderer widget={boundWidget()} runtime values={{ t1: reading(10, 'BAD') }} />,
    )
    const wrapper = container.querySelector('[data-quality="bad"]')
    expect(wrapper).not.toBeNull()
    expect(wrapper).toHaveClass('outline-dashed')
    expect(screen.getByText(/Chất lượng dữ liệu xấu/)).toBeInTheDocument()
  })

  it('marks missing or null value as noValue at runtime', () => {
    const { container } = renderWithProviders(<WidgetRenderer widget={boundWidget()} runtime values={{}} />)
    const wrapper = container.querySelector('[data-quality="noValue"]')
    expect(wrapper).not.toBeNull()
    expect(wrapper).toHaveClass('opacity-50')
  })

  it('marks stale quality when global stale context is true and snapshot is ok', () => {
    const { container } = renderWithProviders(
      <LiveDataStaleProvider stale={true}>
        <WidgetRenderer widget={boundWidget()} runtime values={{ t1: reading(10, 'GOOD') }} />
      </LiveDataStaleProvider>,
    )
    const wrapper = container.querySelector('[data-quality="stale"]')
    expect(wrapper).not.toBeNull()
    expect(wrapper).toHaveClass('opacity-60')
  })
})
