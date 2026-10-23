import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeAuthContext, type RuntimeAuthControls } from '../hooks/useRuntimeAuth'
import type { DesignerWidget } from '../types'
import { executeEventAction } from '../utils/execute-action.utils'
import { InputWidget } from './ControlWidgets'
import { TextWidget } from './TextWidget'

function widget(type: string, config: Record<string, unknown>): DesignerWidget {
  return { id: `${type}-1`, type, x: 0, y: 0, width: 200, height: 40, config } as DesignerWidget
}

function controls(extra: Partial<RuntimeAuthControls> = {}): RuntimeAuthControls {
  return { fields: {}, setField: vi.fn(), message: null, run: vi.fn().mockResolvedValue(true), ...extra }
}

describe('sign-in widgets', () => {
  it('a sign-in INPUT feeds the form instead of a tag, and masks passwords', () => {
    const auth = controls({ fields: { employeeCode: 'NV' } })
    renderWithProviders(
      <RuntimeAuthContext.Provider value={auth}>
        <InputWidget widget={widget('INPUT', { authField: 'employeeCode' })} runtime />
        <InputWidget widget={widget('INPUT', { authField: 'password' })} runtime />
      </RuntimeAuthContext.Provider>,
    )
    const code = screen.getByDisplayValue('NV')
    fireEvent.change(code, { target: { value: 'NV001' } })
    expect(auth.setField).toHaveBeenCalledWith('employeeCode', 'NV001')
    expect(screen.getByPlaceholderText('Mật khẩu')).toHaveAttribute('type', 'password')
  })

  it('a TEXT shows the sign-in message, and a placeholder on the design canvas', () => {
    const text = widget('TEXT', { textSource: 'authMessage' })
    const { unmount } = renderWithProviders(
      <RuntimeAuthContext.Provider value={controls({ message: { text: 'Sai mật khẩu', tone: 'error' } })}>
        <TextWidget widget={text} runtime />
      </RuntimeAuthContext.Provider>,
    )
    expect(screen.getByText('Sai mật khẩu')).toBeInTheDocument()
    unmount()
    renderWithProviders(<TextWidget widget={text} />)
    expect(screen.getByText('Thông báo đăng nhập')).toBeInTheDocument()
  })

  it('a failed LOGIN action stops the chain', async () => {
    const run = vi.fn().mockResolvedValue(false)
    const action = { event: 'CLICK', action: 'LOGIN', target: null, config: {}, sortOrder: 0 }
    await expect(
      executeEventAction(action as never, 'CLICK', {}, { host: null, auth: controls({ run }), source: 'test' }),
    ).resolves.toBe(false)
    expect(run).toHaveBeenCalledWith('LOGIN')
    // No sign-in controls (design canvas): nothing runs.
    await expect(
      executeEventAction(action as never, 'CLICK', {}, { host: null, source: 'test' }),
    ).resolves.toBeUndefined()
  })
})
