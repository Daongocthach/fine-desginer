import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { CodeEditorHeader } from './CodeEditorHeader'

function setup(canEdit = true) {
  const callbacks = {
    onNameChange: vi.fn(),
    onWordWrapChange: vi.fn(),
    onMinimapChange: vi.fn(),
    onThemeChange: vi.fn(),
    onHelpChange: vi.fn(),
    onFullscreenChange: vi.fn(),
    onFormat: vi.fn(async () => {}),
    onDelete: vi.fn(),
  }
  renderWithProviders(
    <CodeEditorHeader
      name="actions.js"
      kind="SCRIPT"
      canEdit={canEdit}
      pending={false}
      dirty={false}
      usages={[]}
      canDelete={canEdit}
      confirmDelete={false}
      wordWrap
      showMinimap={false}
      editorTheme="light"
      showHelp={false}
      isFullscreen
      {...callbacks}
    />,
  )
  return callbacks
}

describe('CodeEditorHeader', () => {
  it('keeps editor options in the menu and lets the user change word wrap', async () => {
    const callbacks = setup()
    const user = userEvent.setup()
    expect(screen.queryByRole('menuitemcheckbox')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Thao tác' }))
    const wrap = screen.getByRole('menuitemcheckbox', { name: 'Xuống dòng' })
    expect(wrap).toHaveAttribute('aria-checked', 'true')
    await user.click(wrap)
    expect(callbacks.onWordWrapChange).toHaveBeenCalledWith(false)
  })

  it('moves deleting the saved file into the Actions menu', async () => {
    const callbacks = setup()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Thao tác' }))
    await user.click(screen.getByRole('menuitem', { name: 'Xóa file' }))
    expect(callbacks.onDelete).toHaveBeenCalledOnce()
  })

  it('disables name editing and formatting for read-only users', async () => {
    setup(false)
    expect(screen.getByRole('textbox')).toBeDisabled()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Thao tác' }))
    expect(screen.getByRole('menuitem', { name: /Định dạng/ })).toHaveAttribute('data-disabled')
  })
})
