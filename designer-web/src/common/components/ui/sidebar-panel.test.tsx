import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { SidebarSearchHeader } from './sidebar-panel'

describe('SidebarSearchHeader', () => {
  it('renders a visible panel title along with search input and actions', () => {
    const onChange = vi.fn()
    render(
      <SidebarSearchHeader
        title="Truyền thông"
        value="opc"
        onChange={onChange}
        placeholder="Tìm kết nối"
        label="Tìm kiếm kết nối"
        clearLabel="Xóa tìm kiếm"
        actions={<span data-testid="header-action">Action</span>}
      />,
    )

    const heading = screen.getByRole('heading', { level: 2, name: 'Truyền thông' })
    expect(heading).toBeInTheDocument()
    expect(heading).not.toHaveClass('sr-only')
    expect(screen.getByTestId('header-action')).toBeInTheDocument()

    const clearButton = screen.getByRole('button', { name: 'Xóa tìm kiếm' })
    fireEvent.click(clearButton)
    expect(onChange).toHaveBeenCalledWith('')
  })
})
