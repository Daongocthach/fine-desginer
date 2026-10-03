import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget } from '../types'
import { WidgetRenderer } from './WidgetRenderer'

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
