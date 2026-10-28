import { fireEvent, screen as view, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { LAYOUT_TEMPLATES } from '../../constants/layout-templates.constants'
import { ProjectTemplatesTab } from './ProjectTemplatesTab'

describe('ProjectTemplatesTab', () => {
  it('lists every template and inserts only after the preview is confirmed', () => {
    const onInsert = vi.fn()
    renderWithProviders(<ProjectTemplatesTab screenWidth={1920} screenHeight={1080} onInsert={onInsert} />)

    expect(view.getAllByRole('button', { name: /^Xem trước / })).toHaveLength(LAYOUT_TEMPLATES.length)
    fireEvent.click(view.getByRole('button', { name: 'Xem trước Menu trái' }))
    expect(onInsert).not.toHaveBeenCalled()

    const dialog = view.getByRole('dialog')
    expect(within(dialog).getByText(/1920×1080/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Chèn vào màn hình' }))
    expect(onInsert).toHaveBeenCalledWith('leftSidebar', 'light')
    expect(view.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('filters templates by name', () => {
    renderWithProviders(<ProjectTemplatesTab screenWidth={1280} screenHeight={720} onInsert={vi.fn()} />)
    fireEvent.change(view.getByRole('textbox', { name: 'Tìm mẫu bố cục' }), { target: { value: 'header scada' } })
    expect(
      view.getAllByRole('button', { name: /^Xem trước / }).map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Xem trước Header SCADA'])
  })
  it('includes the selected theme in drag payloads and keeps each card independent', async () => {
    renderWithProviders(<ProjectTemplatesTab screenWidth={1280} screenHeight={720} onInsert={vi.fn()} />)
    // Cards follow the gallery order: header, left menu, right menu; the theme is chosen in each card's menu.
    const openMenu = (index: number) =>
      fireEvent.keyDown(view.getAllByRole('button', { name: 'Thao tác' })[index], { key: 'Enter' })
    openMenu(1)
    fireEvent.click(await view.findByRole('menuitemradio', { name: 'Dark' }))
    openMenu(0)
    expect(await view.findByRole('menuitemradio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    const setData = vi.fn()
    fireEvent.dragStart(view.getByRole('button', { name: 'Xem trước Menu trái' }), {
      dataTransfer: { setData, effectAllowed: '' },
    })
    expect(JSON.parse(setData.mock.calls[0][1]).symbolId).toBe('template:leftSidebar:dark')
  })
})
