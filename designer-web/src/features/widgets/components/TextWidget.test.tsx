import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import i18n from '@/i18n/config'
import { TextWidget, TextBox } from './TextWidget'
import { TextOverflowSelect } from '@/features/designer/components/inspector/figma-design/TextFields'
import type { DesignerWidget } from '../types'
import { resolveTextStyle } from '../utils/text-style.utils'
import userEvent from '@testing-library/user-event'

describe('TextWidget shrink to fit', () => {
  beforeAll(() => {
    if (!window.HTMLElement.prototype.hasPointerCapture) {
      window.HTMLElement.prototype.hasPointerCapture = () => false
    }
    if (!window.HTMLElement.prototype.setPointerCapture) {
      window.HTMLElement.prototype.setPointerCapture = () => {}
    }
    if (!window.HTMLElement.prototype.releasePointerCapture) {
      window.HTMLElement.prototype.releasePointerCapture = () => {}
    }
    if (!window.HTMLElement.prototype.scrollIntoView) {
      window.HTMLElement.prototype.scrollIntoView = () => {}
    }
  })

  const baseWidget: DesignerWidget = {
    id: 'w-text-1',
    type: 'TEXT',
    x: 0,
    y: 0,
    width: 100,
    height: 30,
    rotation: 0,
    zIndex: 1,
    visible: true,
    config: {
      text: '123456789.012345',
      fontSize: 24,
      textOverflow: 'shrink',
    },
    bindings: [],
    actions: [],
  }

  it('renders a single-line text span with shrinkToFit enabled', () => {
    const { container } = render(<TextWidget widget={baseWidget} />)
    const textSpan = container.querySelector('span.whitespace-nowrap')
    expect(textSpan).toBeInTheDocument()
    expect(textSpan?.textContent).toBe('123456789.012345')
  })

  /**
   * jsdom has no layout: fake the layout sizes the hook reads. The text span's
   * width at 24px is `textWidthAt24` and scales with its font size; the box is
   * `boxWidth` x 30. getBoundingClientRect() reports a 2x zoom (canvas zoom or
   * runtime stage scale), which must not change the result.
   */
  function mockLayout(textWidthAt24: number, boxWidth: number) {
    const proto = HTMLElement.prototype
    const saved = (['offsetWidth', 'offsetHeight', 'clientWidth', 'clientHeight'] as const).map(
      (key) => [key, Object.getOwnPropertyDescriptor(proto, key)] as const,
    )
    const originalRect = proto.getBoundingClientRect
    const font = (el: HTMLElement) => parseFloat(el.style.fontSize || '24') / 24
    const size = (el: HTMLElement, axis: 'width' | 'height') =>
      el.tagName === 'SPAN' ? font(el) * (axis === 'width' ? textWidthAt24 : 24) : axis === 'width' ? boxWidth : 30
    Object.defineProperty(proto, 'offsetWidth', {
      configurable: true,
      get() {
        return size(this, 'width')
      },
    })
    Object.defineProperty(proto, 'offsetHeight', {
      configurable: true,
      get() {
        return size(this, 'height')
      },
    })
    Object.defineProperty(proto, 'clientWidth', {
      configurable: true,
      get() {
        return size(this, 'width')
      },
    })
    Object.defineProperty(proto, 'clientHeight', {
      configurable: true,
      get() {
        return size(this, 'height')
      },
    })
    proto.getBoundingClientRect = function () {
      const width = size(this, 'width') * 2
      const height = size(this, 'height') * 2
      return { width, height, top: 0, left: 0, right: width, bottom: height } as DOMRect
    }
    return () => {
      for (const [key, descriptor] of saved) {
        if (descriptor) Object.defineProperty(proto, key, descriptor)
        else delete (proto as unknown as Record<string, unknown>)[key]
      }
      proto.getBoundingClientRect = originalRect
    }
  }

  it('shrinks font size when text overflows container bounds, whatever the zoom', () => {
    const restore = mockLayout(200, 100)
    try {
      const style = resolveTextStyle({ fontSize: 24, textOverflow: 'shrink' })
      const { container } = render(<TextBox style={style} text="123456789.012345" />)

      const textSpan = container.querySelector('span.whitespace-nowrap') as HTMLElement
      expect(textSpan).toBeInTheDocument()
      // 200px text in a 100px box at 24px font size scales down to 12px
      expect(textSpan.style.fontSize).toBe('12px')
    } finally {
      restore()
    }
  })

  it('does not shrink below sensible minimum (8px)', () => {
    const restore = mockLayout(1000, 50)
    try {
      const style = resolveTextStyle({ fontSize: 24, textOverflow: 'shrink' })
      const { container } = render(<TextBox style={style} text="999999999999999999" />)

      const textSpan = container.querySelector('span.whitespace-nowrap') as HTMLElement
      expect(textSpan).toBeInTheDocument()
      expect(textSpan.style.fontSize).toBe('8px')
    } finally {
      restore()
    }
  })
})

describe('TextOverflowSelect', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en')
  })

  it('includes Shrink to fit mode and selects it correctly', async () => {
    const onConfigChange = vi.fn()
    const style = resolveTextStyle({ textOverflow: 'shrink' })

    render(<TextOverflowSelect style={style} onConfigChange={onConfigChange} />)

    // Verify current selection is shrink
    const trigger = screen.getByRole('combobox')
    expect(trigger).toHaveTextContent(/Shrink to fit/i)

    // Open select and change to ellipsis
    await userEvent.click(trigger)
    const ellipsisOption = await screen.findByRole('option', { name: /ellipsis/i })
    await userEvent.click(ellipsisOption)

    expect(onConfigChange).toHaveBeenCalledWith({
      wrap: false,
      textOverflow: 'ellipsis',
      shrinkToFit: false,
    })
  })

  it('emits shrinkToFit: true when Shrink to fit is selected', async () => {
    const onConfigChange = vi.fn()
    const style = resolveTextStyle({ wrap: true })

    render(<TextOverflowSelect style={style} onConfigChange={onConfigChange} />)

    const trigger = screen.getByRole('combobox')
    await userEvent.click(trigger)

    const shrinkOption = await screen.findByRole('option', { name: /shrink to fit/i })
    await userEvent.click(shrinkOption)

    expect(onConfigChange).toHaveBeenCalledWith({
      wrap: false,
      textOverflow: 'shrink',
      shrinkToFit: true,
    })
  })
})
