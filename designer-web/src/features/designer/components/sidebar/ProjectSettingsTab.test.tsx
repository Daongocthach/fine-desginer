import { beforeAll, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/render'
import type { Project } from '@/features/projects/types'
import { ProjectSettingsTab } from './ProjectSettingsTab'

const mutateAsync = vi.fn()
vi.mock('@/features/projects/hooks', () => ({ useUpdateProject: () => ({ mutateAsync }) }))
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.setPointerCapture ??= () => undefined
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

const project = {
  id: 'p1',
  name: 'Line 1',
  description: null,
  screenWidth: 1920,
  screenHeight: 1080,
  updatedAt: '2026-11-03T00:00:00Z',
  accessPermission: 'ADMIN',
} as Project

describe('ProjectSettingsTab screen appearance', () => {
  it('saves the project dark mode and screen background', async () => {
    const user = userEvent.setup()
    mutateAsync.mockResolvedValue(project)
    renderWithProviders(<ProjectSettingsTab project={project} onSaved={vi.fn()} />)

    const theme = screen.getByRole('combobox', { name: 'Chế độ sáng / tối' })
    expect(theme).toHaveTextContent('Sáng')
    await user.click(theme)
    await user.click(screen.getByRole('option', { name: 'Tối' }))
    const background = screen.getByLabelText('Màu nền màn hình')
    // Empty: the selected mode's default colour.
    expect(background).toHaveAttribute('placeholder', '#0f172a')
    await user.type(background, '#1e293b')
    await user.click(screen.getByRole('button', { name: 'Lưu tất cả thay đổi' }))

    expect(mutateAsync).toHaveBeenCalledWith({
      id: 'p1',
      payload: expect.objectContaining({ screenTheme: 'dark', screenBackground: '#1e293b' }),
    })
  })
})
