import { fireEvent, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetAction } from '@/features/widgets/types'
import { WidgetActionsPanel } from './WidgetActionsPanel'

vi.mock('@/features/screens/hooks', () => ({
  useProjectScreens: () => ({ data: [], isLoading: false, isError: false }),
}))
vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({
    data: [{ id: 'tw', name: 'Speed', projectId: 'p1', access: 'READ_WRITE', dataType: 'FLOAT' }],
    isLoading: false,
    error: null,
  }),
}))

beforeAll(() => {
  // Radix Select needs these in jsdom.
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

function buttonWith(config: Record<string, unknown>): DesignerWidget {
  return {
    id: 'w',
    type: 'BUTTON',
    x: 0,
    y: 0,
    width: 100,
    height: 40,
    rotation: 0,
    zIndex: 0,
    config: { text: 'Tăng' },
    actions: [{ event: 'CLICK', action: 'WRITE_TAG', target: 'tw', config }],
  }
}

function renderPanel(config: Record<string, unknown>) {
  const onChange = vi.fn<(actions: WidgetAction[]) => void>()
  renderWithProviders(
    <WidgetActionsPanel projectId="p1" widget={buttonWith(config)} widgets={[]} onChange={onChange} />,
  )
  const lastConfig = () => onChange.mock.lastCall?.[0][0]?.config
  return { onChange, lastConfig }
}

describe('WidgetActionsPanel WRITE_TAG safety', () => {
  it('edits min/max only for increments', () => {
    const { lastConfig } = renderPanel({ mode: 'increment', value: 1 })
    const max = screen.getByLabelText('Giá trị lớn nhất')
    fireEvent.change(max, { target: { value: '10' } })
    fireEvent.blur(max)
    expect(lastConfig()).toMatchObject({ mode: 'increment', value: 1, max: 10 })
    const min = screen.getByLabelText('Giá trị nhỏ nhất')
    fireEvent.change(min, { target: { value: 'abc' } })
    fireEvent.blur(min)
    expect(lastConfig()).toMatchObject({ min: undefined })
  })

  it('hides min/max for set actions', () => {
    renderPanel({ mode: 'set', value: 1 })
    expect(screen.queryByLabelText('Giá trị lớn nhất')).toBeNull()
  })

  it('clears the limits when the mode leaves increment', () => {
    const { lastConfig } = renderPanel({ mode: 'increment', value: 1, min: 0, max: 10 })
    fireEvent.click(screen.getByRole('combobox', { name: 'Cách ghi' }))
    fireEvent.click(screen.getByRole('option', { name: 'Đặt giá trị' }))
    expect(lastConfig()).toMatchObject({ mode: 'set', min: undefined, max: undefined })
  })

  it('turns on confirmation and edits its message', () => {
    const first = renderPanel({ mode: 'set', value: 1 })
    expect(screen.queryByLabelText('Nội dung xác nhận')).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: 'Yêu cầu xác nhận trước khi ghi' }))
    expect(first.lastConfig()).toMatchObject({ confirm: true })
  })

  it('saves the confirmation message', () => {
    const { lastConfig } = renderPanel({ mode: 'set', value: 1, confirm: true })
    const message = screen.getByLabelText('Nội dung xác nhận')
    fireEvent.change(message, { target: { value: ' Khởi động bơm? ' } })
    fireEvent.blur(message)
    expect(lastConfig()).toMatchObject({ confirm: true, confirmMessage: 'Khởi động bơm?' })
  })
})
