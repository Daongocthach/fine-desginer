import { beforeAll, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from '@/i18n/config'
import type { DesignerWidget } from '@/features/widgets/types'
import { renderWithProviders } from '@/test/render'
import { TextDesign } from './TextDesign'

vi.mock('../../text-template/TextTemplateField', () => ({
  TextTemplateField: () => <div data-testid="text-template-field">Text template field</div>,
}))

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.setPointerCapture ??= () => undefined
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

function createWidget(config: DesignerWidget['config'] = {}): DesignerWidget {
  return {
    id: 'text-widget-1',
    name: 'Text Widget',
    type: 'TEXT',
    x: 10,
    y: 20,
    width: 100,
    height: 32,
    rotation: 0,
    zIndex: 1,
    config,
  }
}

describe('TextDesign content source', () => {
  it('renders Static text option and shows TextTemplateField when textSource is unset', () => {
    const widget = createWidget()
    renderWithProviders(
      <TextDesign
        widget={widget}
        widgets={[widget]}
        projectId="test-proj"
        onChange={vi.fn()}
        onConfigChange={vi.fn()}
      />,
    )

    const combobox = screen.getByRole('combobox', { name: 'Nguồn nội dung' })
    expect(combobox).toHaveTextContent('Văn bản tĩnh')
    expect(screen.getByTestId('text-template-field')).toBeInTheDocument()
  })

  it('hides TextTemplateField when textSource is set to viewer, viewerRole, or authMessage', () => {
    const widgetViewer = createWidget({ textSource: 'viewer' })
    const { unmount } = renderWithProviders(
      <TextDesign
        widget={widgetViewer}
        widgets={[widgetViewer]}
        projectId="test-proj"
        onChange={vi.fn()}
        onConfigChange={vi.fn()}
      />,
    )
    expect(screen.getByRole('combobox', { name: 'Nguồn nội dung' })).toHaveTextContent('Tên người dùng đăng nhập')
    expect(screen.queryByTestId('text-template-field')).not.toBeInTheDocument()
    unmount()

    const widgetRole = createWidget({ textSource: 'viewerRole' })
    const { unmount: unmountRole } = renderWithProviders(
      <TextDesign
        widget={widgetRole}
        widgets={[widgetRole]}
        projectId="test-proj"
        onChange={vi.fn()}
        onConfigChange={vi.fn()}
      />,
    )
    expect(screen.getByRole('combobox', { name: 'Nguồn nội dung' })).toHaveTextContent('Vai trò người dùng đăng nhập')
    expect(screen.queryByTestId('text-template-field')).not.toBeInTheDocument()
    unmountRole()

    const widgetAuth = createWidget({ textSource: 'authMessage' })
    renderWithProviders(
      <TextDesign
        widget={widgetAuth}
        widgets={[widgetAuth]}
        projectId="test-proj"
        onChange={vi.fn()}
        onConfigChange={vi.fn()}
      />,
    )
    expect(screen.getByRole('combobox', { name: 'Nguồn nội dung' })).toHaveTextContent('Thông báo đăng nhập')
    expect(screen.queryByTestId('text-template-field')).not.toBeInTheDocument()
  })

  it('calls onConfigChange when selecting non-static text sources', async () => {
    const user = userEvent.setup()
    const onConfigChange = vi.fn()
    const widget = createWidget()
    renderWithProviders(
      <TextDesign
        widget={widget}
        widgets={[widget]}
        projectId="test-proj"
        onChange={vi.fn()}
        onConfigChange={onConfigChange}
      />,
    )

    await user.click(screen.getByRole('combobox', { name: 'Nguồn nội dung' }))
    await user.click(screen.getByRole('option', { name: 'Tên người dùng đăng nhập' }))
    expect(onConfigChange).toHaveBeenLastCalledWith({ textSource: 'viewer' })

    await user.click(screen.getByRole('combobox', { name: 'Nguồn nội dung' }))
    await user.click(screen.getByRole('option', { name: 'Vai trò người dùng đăng nhập' }))
    expect(onConfigChange).toHaveBeenLastCalledWith({ textSource: 'viewerRole' })

    await user.click(screen.getByRole('combobox', { name: 'Nguồn nội dung' }))
    await user.click(screen.getByRole('option', { name: 'Thông báo đăng nhập' }))
    expect(onConfigChange).toHaveBeenLastCalledWith({ textSource: 'authMessage' })
  })

  it('clears textSource from config when selecting static text', async () => {
    const user = userEvent.setup()
    const onConfigChange = vi.fn()
    const widget = createWidget({ textSource: 'viewer' })
    renderWithProviders(
      <TextDesign
        widget={widget}
        widgets={[widget]}
        projectId="test-proj"
        onChange={vi.fn()}
        onConfigChange={onConfigChange}
      />,
    )

    await user.click(screen.getByRole('combobox', { name: 'Nguồn nội dung' }))
    await user.click(screen.getByRole('option', { name: 'Văn bản tĩnh' }))
    expect(onConfigChange).toHaveBeenLastCalledWith({ textSource: undefined })
  })

  it('supports English locale with proper labels and options', async () => {
    await i18n.changeLanguage('en')
    try {
      const user = userEvent.setup()
      const onConfigChange = vi.fn()
      const widget = createWidget({ textSource: 'viewerRole' })
      renderWithProviders(
        <TextDesign
          widget={widget}
          widgets={[widget]}
          projectId="test-proj"
          onChange={vi.fn()}
          onConfigChange={onConfigChange}
        />,
      )

      const combobox = screen.getByRole('combobox', { name: 'Content source' })
      expect(combobox).toHaveTextContent('Signed-in user role')
      expect(screen.queryByTestId('text-template-field')).not.toBeInTheDocument()

      await user.click(combobox)
      await user.click(screen.getByRole('option', { name: 'Static text' }))
      expect(onConfigChange).toHaveBeenLastCalledWith({ textSource: undefined })

      await user.click(combobox)
      await user.click(screen.getByRole('option', { name: 'Signed-in user name' }))
      expect(onConfigChange).toHaveBeenLastCalledWith({ textSource: 'viewer' })

      await user.click(combobox)
      await user.click(screen.getByRole('option', { name: 'Sign-in message' }))
      expect(onConfigChange).toHaveBeenLastCalledWith({ textSource: 'authMessage' })
    } finally {
      await i18n.changeLanguage('vi')
    }
  })
})
