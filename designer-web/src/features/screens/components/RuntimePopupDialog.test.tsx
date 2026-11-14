import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '@/features/widgets/types'
import type { Screen } from '../types'
import { RuntimePopupDialog } from './RuntimePopupDialog'

const popupScreen = {
  id: 's-popup',
  projectId: 'p1',
  name: 'Điều khiển bơm',
  // Legacy popup screens carry a type outside ScreenType.
  type: 'POPUP',
  width: 300,
  height: 200,
  isStartup: false,
  designVersion: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
} as unknown as Screen

const startButton: DesignerWidget = {
  id: 'w-start',
  type: 'BUTTON',
  x: 10,
  y: 10,
  width: 120,
  height: 40,
  rotation: 0,
  zIndex: 0,
  config: { text: 'Chạy' },
  bindings: [],
  actions: [{ event: 'CLICK', action: 'WRITE_TAG', target: 't-run', config: { mode: 'set', value: true } }],
}

describe('RuntimePopupDialog', () => {
  it('passes the tag writer to the widgets of the popup screen', async () => {
    const onWriteTag = vi.fn()
    renderWithProviders(
      <RuntimePopupDialog
        stack={["s-popup"]}
        tagMaps={{}}
        projectId="p1"
        languages={[]}
        translations={[]}
        values={{}}
        onNavigate={vi.fn()}
        onOpenPopup={vi.fn()}
        onClose={vi.fn()}
        onWriteTag={onWriteTag}
        screens={[popupScreen]}
        widgetsByScreen={{ 's-popup': [startButton] }}
      />,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Chạy' }, { timeout: 5000 }))
    expect(onWriteTag).toHaveBeenCalledWith('t-run', true)
  })
})
