import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { TagValueSnapshot } from '@/features/tags/types'
import { renderWithProviders } from '@/test/render'
import { EmbeddedScreenContext, type EmbeddedScreenContextValue } from '../hooks/useEmbeddedScreen'
import type { DesignerWidget, WidgetConfig } from '../types'
import { WidgetRenderer } from './WidgetRenderer'

const reading = (value: unknown) => ({ value, quality: 'Good', timestamp: 't', datasourceId: 'd' })
const PAGE_TAG = '44444444-4444-4444-8444-444444444444'

function container(config: WidgetConfig, bound = false): DesignerWidget {
  return {
    id: 'container',
    screenId: 'root',
    type: 'SCREEN_CONTAINER',
    name: 'Container',
    x: 0,
    y: 0,
    width: 200,
    height: 100,
    rotation: 0,
    zIndex: 0,
    config,
    bindings: bound ? [{ property: 'page', tagId: PAGE_TAG, bindingType: 'READ' }] : undefined,
  }
}

function text(id: string, value: string): DesignerWidget {
  return {
    id,
    type: 'TEXT',
    x: 0,
    y: 0,
    width: 100,
    height: 30,
    rotation: 0,
    zIndex: 0,
    config: { text: value },
  }
}

const SCREENS: Record<string, DesignerWidget[]> = {
  on: [text('on-text', 'ON SCREEN')],
  off: [text('off-text', 'OFF SCREEN')],
  two: [text('two-text', 'TWO SCREEN')],
}
const INFO = { width: 400, height: 200, background: '#ffffff', theme: 'light' as const }

function context(overrides: Partial<EmbeddedScreenContextValue> = {}): EmbeddedScreenContextValue {
  return {
    path: [],
    getScreenWidgets: (id) => SCREENS[id],
    getScreenInfo: (id) => (SCREENS[id] ? INFO : undefined),
    ...overrides,
  }
}

function renderContainer(
  widget: DesignerWidget,
  value: EmbeddedScreenContextValue,
  values?: TagValueSnapshot,
  runtime = true,
) {
  return renderWithProviders(
    <EmbeddedScreenContext.Provider value={value}>
      <WidgetRenderer widget={widget} values={values} runtime={runtime} />
    </EmbeddedScreenContext.Provider>,
  )
}

const snapshot = (value: unknown): TagValueSnapshot => ({ [PAGE_TAG]: reading(value) })

describe('ScreenContainerWidget', () => {
  it('shows the screen of the bound page value', () => {
    const config = {
      pages: [
        { value: 'true', screenId: 'on' },
        { value: 'false', screenId: 'off' },
      ],
    }
    const first = renderContainer(container(config, true), context(), snapshot(true))
    expect(screen.getByText('ON SCREEN')).toBeInTheDocument()
    first.unmount()
    renderContainer(container(config, true), context(), snapshot(false))
    expect(screen.getByText('OFF SCREEN')).toBeInTheDocument()
    expect(screen.queryByText('ON SCREEN')).not.toBeInTheDocument()
  })

  it('uses the static page when the page is not bound', () => {
    const config = { page: '2', pages: [{ value: '2', screenId: 'two' }], fit: 'stretch' }
    renderContainer(container(config), context())
    expect(screen.getByText('TWO SCREEN')).toBeInTheDocument()
  })

  it('falls back to the default screen when no page matches', () => {
    const config = { page: '9', pages: [{ value: '1', screenId: 'on' }], defaultScreenId: 'off' }
    renderContainer(container(config), context())
    expect(screen.getByText('OFF SCREEN')).toBeInTheDocument()
  })

  it('shows a notice in the designer when no page is configured', () => {
    renderContainer(container({ pages: [] }), context(), undefined, false)
    expect(screen.getByText('Chưa cấu hình trang')).toBeInTheDocument()
  })

  it('shows nothing at runtime when no page is configured', () => {
    renderContainer(container({ pages: [] }), context())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('refuses to embed the screen that is already on the path', () => {
    renderContainer(container({ page: '1', pages: [{ value: '1', screenId: 'on' }] }), context({ path: ['on'] }))
    expect(screen.getByText('Màn hình này nhúng lại chính nó')).toBeInTheDocument()
    expect(screen.queryByText('ON SCREEN')).not.toBeInTheDocument()
  })

  it('refuses to nest deeper than the limit', () => {
    renderContainer(
      container({ page: '1', pages: [{ value: '1', screenId: 'on' }] }),
      context({ path: ['a', 'b', 'c', 'd'] }),
    )
    expect(screen.getByText('Quá nhiều lớp màn hình lồng nhau')).toBeInTheDocument()
  })

  it('reports a screen that no longer exists', () => {
    renderContainer(container({ page: '1', pages: [{ value: '1', screenId: 'gone' }] }), context())
    expect(screen.getByText('Màn hình không còn tồn tại')).toBeInTheDocument()
  })

  it('draws the shown screen with the nested canvas when the context provides one', () => {
    const renderScreen = ({ screenId, width }: { screenId: string; width: number }) => (
      <div>{`nested ${screenId} ${width}`}</div>
    )
    renderContainer(container({ page: '1', pages: [{ value: '1', screenId: 'on' }] }), context({ renderScreen }))
    expect(screen.getByText('nested on 400')).toBeInTheDocument()
    expect(screen.queryByText('ON SCREEN')).not.toBeInTheDocument()
  })
})
