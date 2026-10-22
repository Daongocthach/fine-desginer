import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import * as runtimeService from '../services/runtime.service'
import { resetRuntimeSessionStore, useRuntimeSessionStore } from '../stores/runtime-session.store'
import type { RuntimeAccessInfo, RuntimeUser } from '../types/runtime.types'
import { RuntimeAuthScreen } from './RuntimeAuthScreen'

vi.mock('../services/runtime.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/runtime.service')>()),
  runtimeLogin: vi.fn(),
  runtimeRegister: vi.fn(),
}))

const user: RuntimeUser = {
  id: 'u-1',
  employeeCode: 'NV001',
  department: 'Sản xuất',
  workshop: 'Xưởng 1',
  status: 'ACTIVE',
  createdAt: '2026-10-23T00:00:00.000Z',
  roleId: 'r-1',
  role: { id: 'r-1', code: 'VIEWER', name: 'Viewer', permissions: [] },
}

function access(requireApproval: boolean): RuntimeAccessInfo {
  return { projectId: 'p-1', projectName: 'Line 1', mode: 'PROJECT', allowRegister: true, requireApproval }
}

async function register() {
  const ui = userEvent.setup()
  await ui.click(screen.getByRole('button', { name: 'Chưa có tài khoản? Đăng ký' }))
  await ui.type(screen.getByLabelText(/Mã số nhân viên/), ' nv001 ')
  await ui.type(screen.getByLabelText(/Bộ phận/), 'Sản xuất')
  await ui.type(screen.getByLabelText(/Xưởng/), 'Xưởng 1')
  await ui.type(screen.getByLabelText(/^Mật khẩu/), 'secret1')
  await ui.type(screen.getByLabelText(/Nhập lại mật khẩu/), 'secret1')
  await ui.click(screen.getByRole('button', { name: 'Đăng ký' }))
}

describe('RuntimeAuthScreen registration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetRuntimeSessionStore()
  })

  it('registers with employee code, department and workshop, then waits for approval', async () => {
    vi.mocked(runtimeService.runtimeRegister).mockResolvedValue({
      user: { ...user, status: 'PENDING' },
      pendingApproval: true,
    })
    renderWithProviders(<RuntimeAuthScreen access={access(true)} />)
    await register()
    await waitFor(() =>
      expect(runtimeService.runtimeRegister).toHaveBeenCalledWith('p-1', {
        employeeCode: 'nv001',
        department: 'Sản xuất',
        workshop: 'Xưởng 1',
        password: 'secret1',
      }),
    )
    expect(await screen.findByText(/Đã gửi đăng ký/)).toBeInTheDocument()
    expect(runtimeService.runtimeLogin).not.toHaveBeenCalled()
  })

  it('signs the new account in at once when approval is not required', async () => {
    vi.mocked(runtimeService.runtimeRegister).mockResolvedValue({ user, pendingApproval: false })
    vi.mocked(runtimeService.runtimeLogin).mockResolvedValue({ accessToken: 'token', user })
    renderWithProviders(<RuntimeAuthScreen access={access(false)} />)
    expect(screen.queryByText('Tài khoản mới phải được quản trị dự án duyệt.')).not.toBeInTheDocument()
    await register()
    await waitFor(() =>
      expect(runtimeService.runtimeLogin).toHaveBeenCalledWith('p-1', { employeeCode: 'nv001', password: 'secret1' }),
    )
    expect(useRuntimeSessionStore.getState()).toMatchObject({ status: 'authenticated', accessToken: 'token' })
  })
})
