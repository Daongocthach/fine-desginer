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
    fireEvent.click(view.getByRole('button', { name: 'Xem trước Header + Left sidebar' }))
    expect(onInsert).not.toHaveBeenCalled()

    const dialog = view.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Header + Left sidebar' })).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Chèn vào màn hình' }))
    expect(onInsert).toHaveBeenCalledWith('appShell', 'light')
    expect(view.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('filters templates by name', () => {
    renderWithProviders(<ProjectTemplatesTab screenWidth={1280} screenHeight={720} onInsert={vi.fn()} />)
    fireEvent.change(view.getByRole('textbox', { name: 'Tìm mẫu bố cục' }), { target: { value: 'light mode' } })
    expect(
      view.getAllByRole('button', { name: /^Xem trước / }).map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Xem trước Header + Left sidebar (Light mode)'])
  })
  it('drags templates in their light theme', () => {
    renderWithProviders(<ProjectTemplatesTab screenWidth={1280} screenHeight={720} onInsert={vi.fn()} />)
    const setData = vi.fn()
    fireEvent.dragStart(view.getByRole('button', { name: 'Xem trước Header + Left sidebar' }), {
      dataTransfer: { setData, effectAllowed: '' },
    })
    expect(JSON.parse(setData.mock.calls[0][1]).symbolId).toBe('template:appShell:light')
  })
})
