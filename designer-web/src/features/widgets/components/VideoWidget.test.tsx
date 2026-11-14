import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { TagValueSnapshot } from '@/features/tags/types'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetConfig } from '../types'
import { safeVideoSource, videoSettings } from '../utils/video.utils'
import { WidgetRenderer } from './WidgetRenderer'

const SRC_TAG = '66666666-6666-4666-8666-666666666666'

function video(config: WidgetConfig, bound = false): DesignerWidget {
  return {
    id: 'video-1',
    type: 'VIDEO',
    name: 'Line camera',
    x: 0,
    y: 0,
    width: 320,
    height: 180,
    rotation: 0,
    zIndex: 0,
    config,
    bindings: bound ? [{ property: 'src', tagId: SRC_TAG, bindingType: 'READ' }] : undefined,
  }
}

function videoElement(): HTMLVideoElement {
  const element = document.querySelector('video')
  if (!element) throw new Error('no video element')
  return element
}

describe('videoSettings', () => {
  it('defaults to muted autoplay in a loop, without controls', () => {
    expect(videoSettings({ src: '/uploads/screens/s/v.mp4' })).toEqual({
      src: '/uploads/screens/s/v.mp4',
      poster: '',
      autoplay: true,
      loop: true,
      muted: true,
      controls: false,
      objectFit: 'contain',
    })
  })

  it('lets a bound source win and drops unsafe sources', () => {
    expect(videoSettings({ src: '/a.mp4' }, 'https://cam.local/live.mp4').src).toBe('https://cam.local/live.mp4')
    expect(videoSettings({ src: '/a.mp4' }, 'javascript:alert(1)').src).toBe('/a.mp4')
    expect(safeVideoSource('data:video/mp4;base64,AAAA')).toBe('')
    expect(safeVideoSource('//evil.example/v.mp4')).toBe('')
    expect(videoSettings({ objectFit: 'stretch' }).objectFit).toBe('contain')
  })
})

describe('VideoWidget', () => {
  it('plays at runtime with the configured options', () => {
    renderWithProviders(
      <WidgetRenderer
        runtime
        widget={video({ src: 'https://cam.local/a.mp4', loop: false, muted: true, controls: true, objectFit: 'cover' })}
      />,
    )
    const element = videoElement()
    expect(element.getAttribute('src')).toBe('https://cam.local/a.mp4')
    expect(element.autoplay).toBe(true)
    expect(element.loop).toBe(false)
    expect(element.muted).toBe(true)
    expect(element.controls).toBe(true)
    expect(element.style.objectFit).toBe('cover')
  })

  it('shows only the first frame on the design canvas: no autoplay, no pointer events', () => {
    renderWithProviders(<WidgetRenderer widget={video({ src: 'https://cam.local/a.mp4', autoplay: true })} />)
    const element = videoElement()
    expect(element.autoplay).toBe(false)
    expect(element.getAttribute('preload')).toBe('metadata')
    expect(element.className).toContain('pointer-events-none')
  })

  it('plays the bound source', () => {
    const values: TagValueSnapshot = {
      [SRC_TAG]: { value: 'https://cam.local/b.webm', quality: 'Good', timestamp: 't', datasourceId: 'd' },
    }
    renderWithProviders(<WidgetRenderer runtime values={values} widget={video({ src: '' }, true)} />)
    expect(videoElement().getAttribute('src')).toBe('https://cam.local/b.webm')
  })

  it('shows a placeholder without a source', () => {
    renderWithProviders(<WidgetRenderer widget={video({ src: '' })} />)
    expect(document.querySelector('video')).toBeNull()
    expect(screen.getByText('Video')).toBeInTheDocument()
  })
})
