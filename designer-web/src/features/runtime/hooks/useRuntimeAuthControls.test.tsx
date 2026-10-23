import { act } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/api/api-error'
import { renderHookWithProviders } from '@/test/render'
import * as runtimeService from '../services/runtime.service'
import { resetRuntimeSessionStore, useRuntimeSessionStore } from '../stores/runtime-session.store'
import type { RuntimeUser } from '../types/runtime.types'
import { useRuntimeAuthControls } from './useRuntimeAuthControls'

vi.mock('../services/runtime.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/runtime.service')>()),
  runtimeLogin: vi.fn(),
  runtimeRegister: vi.fn(),
  runtimeLogout: vi.fn(),
}))

const user: RuntimeUser = {
  id: 'u-1',
  employeeCode: 'NV001',
  department: null,
  workshop: null,
  status: 'ACTIVE',
  createdAt: '2026-10-23T00:00:00.000Z',
  roleId: 'r-1',
  role: { id: 'r-1', code: 'VIEWER', name: 'Viewer', permissions: [] },
}

function setup() {
  const callbacks = { onSignedIn: vi.fn(), onSignedOut: vi.fn(), onManageAccounts: vi.fn() }
  const { result } = renderHookWithProviders(() => useRuntimeAuthControls({ projectId: 'p-1', ...callbacks }))
  return { result, ...callbacks }
}

describe('useRuntimeAuthControls', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetRuntimeSessionStore()
  })

  it('signs in with the screen fields and stops the chain on missing or wrong credentials', async () => {
    const { result, onSignedIn } = setup()
    let ok: boolean | undefined
    await act(async () => {
      ok = await result.current.run('LOGIN')
    })
    expect(ok).toBe(false)
    expect(result.current.message).toMatchObject({ tone: 'error', text: 'Nhập mã số nhân viên và mật khẩu.' })

    act(() => {
      result.current.setField('employeeCode', ' nv001 ')
      result.current.setField('password', 'wrong')
    })
    vi.mocked(runtimeService.runtimeLogin).mockRejectedValueOnce(new ApiError('Invalid', { status: 401 }))
    await act(async () => {
      ok = await result.current.run('LOGIN')
    })
    expect(ok).toBe(false)
    expect(result.current.message?.tone).toBe('error')
    expect(onSignedIn).not.toHaveBeenCalled()

    vi.mocked(runtimeService.runtimeLogin).mockResolvedValueOnce({ accessToken: 'token', user })
    await act(async () => {
      ok = await result.current.run('LOGIN')
    })
    expect(ok).toBe(true)
    expect(runtimeService.runtimeLogin).toHaveBeenLastCalledWith('p-1', { employeeCode: 'nv001', password: 'wrong' })
    expect(onSignedIn).toHaveBeenCalledTimes(1)
    expect(result.current.fields).toEqual({})
    expect(useRuntimeSessionStore.getState()).toMatchObject({ status: 'authenticated', accessToken: 'token' })
  })

  it('registers with the screen fields and checks the confirmation when the screen has it', async () => {
    const { result } = setup()
    act(() => {
      result.current.setField('employeeCode', 'NV002')
      result.current.setField('password', 'secret1')
      result.current.setField('confirmPassword', 'other')
      result.current.setField('department', 'Sản xuất')
      result.current.setField('workshop', 'Xưởng 1')
    })
    let ok: boolean | undefined
    await act(async () => {
      ok = await result.current.run('REGISTER')
    })
    expect(ok).toBe(false)
    expect(runtimeService.runtimeRegister).not.toHaveBeenCalled()

    act(() => result.current.setField('confirmPassword', 'secret1'))
    vi.mocked(runtimeService.runtimeRegister).mockResolvedValueOnce({ user, pendingApproval: true })
    await act(async () => {
      ok = await result.current.run('REGISTER')
    })
    expect(ok).toBe(true)
    expect(runtimeService.runtimeRegister).toHaveBeenCalledWith('p-1', {
      employeeCode: 'NV002',
      password: 'secret1',
      department: 'Sản xuất',
      workshop: 'Xưởng 1',
    })
    expect(result.current.message).toMatchObject({ tone: 'info' })
  })

  it('opens the account list only for roles that may see accounts', async () => {
    const { result, onManageAccounts } = setup()
    let ok: boolean | undefined
    await act(async () => {
      ok = await result.current.run('MANAGE_ACCOUNTS')
    })
    expect(ok).toBe(false)
    expect(onManageAccounts).not.toHaveBeenCalled()

    useRuntimeSessionStore.getState().setSession('p-1', {
      accessToken: 't',
      user: { ...user, role: { ...user.role!, permissions: ['users.view'] } },
    })
    await act(async () => {
      ok = await result.current.run('MANAGE_ACCOUNTS')
    })
    expect(ok).toBe(true)
    expect(onManageAccounts).toHaveBeenCalledTimes(1)
  })
})
