import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { setAssetUrlRewriter } from '@/services/api'
import { createReleaseAssetRewriter } from '@/features/runtime/utils/runtime-release.utils'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { ImageWidget } from './ImageWidget'
import { InputWidget } from './ControlWidgets'
import { WidgetRenderer } from './WidgetRenderer'

function widget(type: string, config: Record<string, unknown>): DesignerWidget {
  return { id: 'w1', type, name: 'Pump', x: 0, y: 0, width: 200, height: 120, rotation: 0, zIndex: 0, config }
}

const STATES = [
  { value: 'on', src: '/on.png', alt: 'Running' },
  { value: 0, src: '/off.png' },
]

describe('ImageWidget asset references', () => {
  afterEach(() => setAssetUrlRewriter(null))

  it.each([false, true])('resolves static, bound and state assets with runtime=%s', (runtime) => {
    const image = widget('IMAGE', {
      src: 'asset:default-id',
      states: [{ value: 'on', src: 'asset:on-id' }],
    })
    const { container, rerender } = renderWithProviders(
      <WidgetRenderer widget={image} projectId="p1" runtime={runtime} />,
    )
    const src = () => container.querySelector('img')!.getAttribute('src')
    expect(src()).toBe(`${window.location.origin}/uploads/projects/p1/assets/default-id.webp`)
    rerender(<ImageWidget widget={image} projectId="p1" values={{ src: 'asset:bound-id' }} />)
    expect(src()).toBe(`${window.location.origin}/uploads/projects/p1/assets/bound-id.webp`)
    rerender(<ImageWidget widget={image} projectId="p1" value="on" />)
    expect(src()).toBe(`${window.location.origin}/uploads/projects/p1/assets/on-id.webp`)
  })

  it('preserves release asset mapping', () => {
    const upload = '/uploads/projects/p1/assets/image-id.webp'
    setAssetUrlRewriter(
      createReleaseAssetRewriter('/runtime-releases/p1/r1/', {
        media: [upload],
        assets: { 'asset:image-id': upload },
      }),
    )
    const { container } = renderWithProviders(
      <ImageWidget widget={widget('IMAGE', { src: 'asset:image-id' })} projectId="p1" />,
    )
    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      `${window.location.origin}/runtime-releases/p1/r1/media/projects/p1/assets/image-id.webp`,
    )
  })
})

describe('ImageWidget enlargement', () => {
  it('opens the current image without cropping and closes the popup', () => {
    renderWithProviders(
      <ImageWidget
        runtime
        widget={widget('IMAGE', { src: '/default.png', objectFit: 'cover', zoomOnClick: true, states: STATES })}
        value="on"
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to ảnh khi nhấn' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', expect.stringContaining('/on.png'))
    expect(within(dialog).getByRole('img')).toHaveClass('object-contain')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the configured icon in Design and can hide it while keeping runtime enlargement', () => {
    const config = { src: '/default.png', zoomOnClick: true, zoomIconColor: '#ff0000', zoomIconSize: 32 }
    const { container, rerender } = renderWithProviders(<ImageWidget widget={widget('IMAGE', config)} />)
    const icon = container.querySelector('svg')!
    expect(icon).toHaveAttribute('width', '32')
    expect(icon.parentElement).toHaveStyle({ color: '#ff0000' })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    rerender(<ImageWidget runtime widget={widget('IMAGE', { ...config, showZoomIcon: false })} />)
    expect(container.querySelector('svg')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to ảnh khi nhấn' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('renders a chosen icon and falls back for an unknown icon', async () => {
    const config = { src: '/default.png', zoomOnClick: true, zoomIcon: 'zoom-in' }
    const { container, rerender } = renderWithProviders(<ImageWidget widget={widget('IMAGE', config)} />)
    await waitFor(() => expect(container.querySelector('svg circle')).toBeInTheDocument())
    rerender(<ImageWidget widget={widget('IMAGE', { ...config, zoomIcon: 'unknown-icon' })} />)
    expect(container.querySelector('.lucide-maximize-2')).toBeInTheDocument()
  })

  it.each([undefined, 'light', 'dark'])('uses the widget popup theme %s', (zoomPopupTheme) => {
    renderWithProviders(
      <ImageWidget runtime widget={widget('IMAGE', { src: '/default.png', zoomOnClick: true, zoomPopupTheme })} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to ảnh khi nhấn' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('data-hmi-theme', zoomPopupTheme ?? 'light')
    expect(dialog).toHaveClass('hmi-theme')
    expect(dialog.style.backgroundColor).toBe('var(--hmi-surface)')
  })

  it.each([
    { background: '#0B1822', theme: 'dark' },
    { background: 'rgb(240, 240, 240)', theme: 'light' },
  ])('fills the popup with the image background $background', ({ background, theme }) => {
    renderWithProviders(
      <ImageWidget runtime widget={widget('IMAGE', { src: '/default.png', zoomOnClick: true, background })} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to ảnh khi nhấn' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.style.backgroundColor).not.toBe('var(--hmi-surface)')
    expect(dialog.style.backgroundColor).toBeTruthy()
    expect(dialog).toHaveAttribute('data-hmi-theme', theme)
  })

  it.each([undefined, 'screen', 'light', 'dark'])(
    'follows a dark screen unless overridden with %s',
    (zoomPopupTheme) => {
      renderWithProviders(
        <div data-hmi-theme="dark">
          <ImageWidget runtime widget={widget('IMAGE', { src: '/default.png', zoomOnClick: true, zoomPopupTheme })} />
        </div>,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Phóng to ảnh khi nhấn' }))
      expect(screen.getByRole('dialog')).toHaveAttribute(
        'data-hmi-theme',
        zoomPopupTheme === 'light' ? 'light' : 'dark',
      )
    },
  )

  it.each([
    { runtime: true, zoomOnClick: false },
    { runtime: false, zoomOnClick: true },
    { runtime: true, zoomOnClick: undefined },
  ])('keeps enlargement inactive for %j', ({ runtime, zoomOnClick }) => {
    renderWithProviders(
      <ImageWidget runtime={runtime} widget={widget('IMAGE', { src: '/default.png', zoomOnClick })} />,
    )
    expect(screen.queryByRole('button', { name: 'Phóng to ảnh khi nhấn' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('img'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('ImageWidget states', () => {
  it('picks the image and alt text of the state matching the bound value', () => {
    const image = widget('IMAGE', { src: '/default.png', alt: 'Default', states: STATES })
    const { container, rerender } = renderWithProviders(<ImageWidget widget={image} values={{ value: 'on' }} />)
    const img = () => container.querySelector('img')!
    expect(img().getAttribute('src')).toContain('/on.png')
    expect(img()).toHaveAttribute('alt', 'Running')
    // Values are compared as text; a state without alt keeps the widget alt.
    rerender(<ImageWidget widget={image} value={0} />)
    expect(img().getAttribute('src')).toContain('/off.png')
    expect(img()).toHaveAttribute('alt', 'Default')
  })

  it('uses the static value, then the src binding, then the static src', () => {
    const image = widget('IMAGE', { src: '/default.png', value: 'on', states: STATES })
    const { container, rerender } = renderWithProviders(<ImageWidget widget={image} />)
    const src = () => container.querySelector('img')!.getAttribute('src')
    expect(src()).toContain('/on.png')
    rerender(<ImageWidget widget={image} values={{ value: 'unknown', src: '/bound.png' }} />)
    expect(src()).toContain('/bound.png')
    rerender(<ImageWidget widget={image} values={{ value: 'unknown' }} />)
    expect(src()).toContain('/default.png')
  })

  it('renders a saved IMAGE_CHANGER through the IMAGE renderer', () => {
    const changer = widget('IMAGE_CHANGER', { src: '/default.png', value: 'on', states: STATES })
    const { container } = renderWithProviders(<WidgetRenderer widget={changer} />)
    expect(container.querySelector('img')!.getAttribute('src')).toContain('/on.png')
  })
})

describe('InputWidget', () => {
  it('shows a text field unless the input type is number', () => {
    const { container, rerender } = renderWithProviders(
      <InputWidget widget={widget('INPUT', { value: 'abc', placeholder: 'Name' })} />,
    )
    const input = () => container.querySelector('input')!
    expect(input()).toHaveValue('abc')
    expect(input()).not.toHaveClass('font-mono')
    rerender(<InputWidget widget={widget('INPUT', { inputType: 'number', value: 12.345, decimals: 1, unit: 'bar' })} />)
    expect(input()).toHaveValue('12.3')
    expect(input()).toHaveClass('font-mono')
    expect(container).toHaveTextContent('bar')
  })

  it('renders saved TEXT_INPUT and NUMERIC_INPUT widgets as INPUT', () => {
    const text = renderWithProviders(<WidgetRenderer widget={widget('TEXT_INPUT', { value: 'Operator' })} />)
    expect(text.container.querySelector('input')).toHaveValue('Operator')
    text.unmount()
    const numeric = renderWithProviders(<WidgetRenderer widget={widget('NUMERIC_INPUT', { value: 50, unit: '%' })} />)
    expect(numeric.container.querySelector('input')).toHaveValue('50')
    expect(numeric.container.querySelector('input')).toHaveClass('font-mono')
  })
})
