import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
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

vi.mock('@/features/project-code/hooks/useProjectCode', () => ({
  useProjectCode: () => ({
    data: [
      {
        id: 'script-1',
        projectId: 'p1',
        kind: 'SCRIPT',
        name: 'pumps/start.js',
        source: 'export const start = (ctx) => ctx\nexport async function stop(ctx) {}',
        revision: 1,
        usages: [],
      },
    ],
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

describe('WidgetActionsPanel chains', () => {
  function Stateful({ onSave }: { onSave: (actions: WidgetAction[]) => void }) {
    const [actions, setActions] = useState<WidgetAction[]>([])
    const widget: DesignerWidget = { ...buttonWith({}), actions }
    return (
      <WidgetActionsPanel
        projectId="p1"
        widget={widget}
        widgets={[]}
        onChange={(next) => {
          setActions(next)
          onSave(next)
        }}
      />
    )
  }

  it('adds Write tag then Run script to CLICK, reorders them, and saves the shown order as sortOrder', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn<(actions: WidgetAction[]) => void>()
    renderWithProviders(<Stateful onSave={onSave} />)
    const click = screen.getByRole('region', { name: 'Khi nhấn' })
    await user.click(within(click).getByRole('button', { name: 'Thêm hành động' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Ghi tag' }))
    await user.click(within(click).getByRole('button', { name: 'Thêm hành động' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Chạy script' }))
    let saved = onSave.mock.lastCall![0]
    expect(saved.map((action) => [action.event, action.action, action.sortOrder])).toEqual([
      ['CLICK', 'WRITE_TAG', 0],
      ['CLICK', 'RUN_SCRIPT', 1],
    ])
    // The script form lists the exported functions (no free text); the first one is chosen.
    expect(saved[1].config).toMatchObject({ assetId: 'script-1', function: 'start' })

    const steps = within(click).getAllByRole('listitem')
    await user.click(within(steps[1]).getByRole('button', { name: 'Thao tác khác' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Chuyển lên' }))
    saved = onSave.mock.lastCall![0]
    expect(saved.map((action) => [action.action, action.sortOrder])).toEqual([
      ['RUN_SCRIPT', 0],
      ['WRITE_TAG', 1],
    ])
  })

  it('flags a function the script no longer exports', () => {
    renderWithProviders(
      <WidgetActionsPanel
        projectId="p1"
        widget={{
          ...buttonWith({}),
          actions: [{ event: 'CLICK', action: 'RUN_SCRIPT', config: { assetId: 'script-1', function: 'main' } }],
        }}
        widgets={[]}
        onChange={vi.fn()}
      />,
    )
    expect(screen.getByText('Hàm "main" không tồn tại trong file')).toBeInTheDocument()
  })

  it('creates and edits a FOCUS_3D action targeting a MODEL_3D widget on the screen', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn<(actions: WidgetAction[]) => void>()
    const modelWidget: DesignerWidget = {
      id: 'model-1',
      type: 'MODEL_3D',
      name: 'Factory 3D',
      x: 0,
      y: 0,
      width: 600,
      height: 400,
      rotation: 0,
      zIndex: 0,
      config: {},
    }
    function FocusStateful() {
      const [actions, setActions] = useState<WidgetAction[]>([])
      return (
        <WidgetActionsPanel
          projectId="p1"
          widget={{ ...buttonWith({}), actions }}
          widgets={[modelWidget]}
          onChange={(next) => {
            setActions(next)
            onSave(next)
          }}
        />
      )
    }
    renderWithProviders(<FocusStateful />)
    const click = screen.getByRole('region', { name: 'Khi nhấn' })
    await user.click(within(click).getByRole('button', { name: 'Thêm hành động' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Bay camera 3D' }))
    expect(onSave.mock.lastCall![0]).toEqual([
      expect.objectContaining({
        event: 'CLICK',
        action: 'FOCUS_3D',
        target: 'model-1',
        config: { view: 'home' },
      }),
    ])

    await user.click(screen.getByRole('combobox', { name: 'Góc nhìn' }))
    await user.click(await screen.findByRole('option', { name: 'Chi tiết / vật thể 3D' }))
    const partInput = screen.getByLabelText('Key hoặc tên chi tiết 3D')
    fireEvent.change(partInput, { target: { value: 'CNC46' } })
    fireEvent.blur(partInput)
    expect(onSave.mock.lastCall![0][0]).toMatchObject({
      action: 'FOCUS_3D',
      target: 'model-1',
      config: { partKey: 'CNC46' },
    })
  })
})
