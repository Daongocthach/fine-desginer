import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { TableTagItem } from '../../utils/tag-table-item.utils'
import { TagListRow, type TagReading } from './TagListRow'

const tag = { id: 't1', name: 'Pump.Running', type: 'boolean', source: 'OPC UA Simulator' } as TableTagItem

function renderRow(reading?: TagReading) {
  renderWithProviders(<TagListRow tag={tag} reading={reading} picking={false} onDragStart={() => {}} actions={null} />)
  return document.querySelector<HTMLElement>('[data-tag-value="t1"]')!
}

describe('TagListRow', () => {
  it('shows the name on one line with the data type for screen readers, and has tabIndex 0', () => {
    renderRow()
    expect(screen.getByText('Pump.Running')).toBeInTheDocument()
    expect(screen.getByText('Bool')).toBeInTheDocument()
    const row = document.querySelector<HTMLElement>('[data-tag-row="t1"]')!
    expect(row).toHaveAttribute('tabindex', '0')
  })

  it('marks used tags with a blue dot and unused tags with a grey one', () => {
    const { rerender } = renderWithProviders(
      <TagListRow tag={tag} used picking={false} onDragStart={() => {}} actions={null} />,
    )
    expect(document.querySelector('[data-tag-used="t1"]')).toBeInTheDocument()
    expect(screen.getByText('Đã gắn')).toHaveClass('sr-only')
    rerender(<TagListRow tag={tag} picking={false} onDragStart={() => {}} actions={null} />)
    expect(document.querySelector('[data-tag-used="t1"]')).not.toBeInTheDocument()
    expect(screen.queryByText('Đã gắn')).not.toBeInTheDocument()
  })

  it('opens actions from the three-dot button without opening a hover tooltip', async () => {
    const user = userEvent.setup()
    const onMonitor = vi.fn()
    renderWithProviders(
      <TagListRow
        tag={tag}
        picking={false}
        onDragStart={() => {}}
        actions={null}
        menu={{
          canEdit: true,
          showUsages: true,
          onMonitor,
          onWhereUsed: () => {},
          onReplaceTag: () => {},
          onEdit: () => {},
          onDelete: () => {},
        }}
      />,
    )
    await user.hover(document.querySelector<HTMLElement>('[data-tag-row="t1"]')!)
    expect(screen.queryByRole('menuitem', { name: 'Cài đặt cảnh báo' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Thao tác với Pump.Running' }))
    const action = await screen.findByRole('menuitem', { name: 'Cài đặt cảnh báo' })
    expect(screen.queryByText('OPC UA Simulator')).not.toBeInTheDocument()
    await user.click(action)
    expect(onMonitor).toHaveBeenCalledOnce()
  })

  it('opens the replace-tag dialog from the right-click context menu', async () => {
    const user = userEvent.setup()
    const onWhereUsed = vi.fn()
    const onReplaceTag = vi.fn()
    renderWithProviders(
      <TagListRow
        tag={tag}
        picking={false}
        onDragStart={() => {}}
        actions={null}
        menu={{
          canEdit: false,
          showUsages: true,
          onMonitor: () => {},
          onWhereUsed,
          onReplaceTag,
          onEdit: () => {},
          onDelete: () => {},
        }}
      />,
    )
    fireEvent.contextMenu(document.querySelector<HTMLElement>('[data-tag-row="t1"]')!)
    await user.click(await screen.findByRole('menuitem', { name: 'Đổi biến' }))
    expect(onReplaceTag).toHaveBeenCalledOnce()
    expect(onWhereUsed).not.toHaveBeenCalled()
    fireEvent.contextMenu(document.querySelector<HTMLElement>('[data-tag-row="t1"]')!)
    await user.click(await screen.findByRole('menuitem', { name: 'Xem nơi sử dụng' }))
    expect(onWhereUsed).toHaveBeenCalledOnce()
  })

  it('shows good values in a green badge and null in a neutral one', () => {
    expect(renderRow({ value: true, quality: 'Good' })).toHaveClass('text-badge-ok')
    document.body.innerHTML = ''
    const number = renderRow({ value: 42.5, quality: 'Good' })
    expect(number).toHaveTextContent('42.5')
    expect(number).toHaveClass('text-badge-ok')
    document.body.innerHTML = ''
    const nil = renderRow({ value: null, quality: 'Good' })
    expect(nil).toHaveTextContent('null')
    expect(nil).toHaveClass('text-badge-neutral')
  })

  it('shows the leaf name inside a folder, indented, and no value badge before a reading', () => {
    renderWithProviders(
      <TagListRow tag={tag} label="Running" depth={1} picking={false} onDragStart={() => {}} actions={null} />,
    )
    expect(screen.getByText('Running')).toBeInTheDocument()
    expect(screen.queryByText('Pump.Running')).not.toBeInTheDocument()
    expect(document.querySelector('[data-tag-row="t1"]')).toHaveClass('pl-[30px]')
    expect(document.querySelector('[data-tag-value="t1"]')).toBeNull()
  })

  it('marks a bad reading as unavailable', () => {
    const value = renderRow({ value: 1, quality: 'Bad' })
    expect(value).toHaveTextContent('—')
    expect(value).toHaveClass('text-badge-neutral')
  })

  it('opens full value details on click with a copy button', async () => {
    const user = userEvent.setup()
    const longToken = 'tok_'.repeat(60)
    renderRow({ value: longToken, quality: 'Good' })
    expect(screen.queryByTestId('tag-tooltip-value')).not.toBeInTheDocument()
    await user.click(document.querySelector<HTMLElement>('[data-tag-row="t1"]')!)
    expect(await screen.findByTestId('tag-tooltip-value')).toHaveTextContent(longToken)
    expect(screen.getByRole('button', { name: 'Sao chép giá trị' })).toBeInTheDocument()
  })
})
