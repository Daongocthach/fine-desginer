import { act } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast, toastError } from '@/common/components/ui/sonner'
import { ApiError } from '@/services/api/api-error'
import { renderHookWithProviders } from '@/test/render'
import * as services from '../services'
import { useTagWriter } from './useTagWriter'

vi.mock('../services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services')>()),
  writeTagValue: vi.fn(),
}))
vi.mock('@/common/components/ui/sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
  toastError: vi.fn(),
}))

describe('useTagWriter', () => {
  beforeEach(() => vi.clearAllMocks())

  it('writes with the consumer and resolves true on success', async () => {
    vi.mocked(services.writeTagValue).mockResolvedValue({ tagId: 't1', value: 5 } as never)
    const { result } = renderHookWithProviders(() => useTagWriter('p1', 'designer'))
    let ok: boolean | undefined
    await act(async () => {
      ok = await result.current('t1', 5)
    })
    expect(ok).toBe(true)
    expect(services.writeTagValue).toHaveBeenCalledWith('p1', { tagId: 't1', value: 5, consumer: 'designer' })
    expect(toast.success).toHaveBeenCalledTimes(1)
  })

  it('resolves false and shows the error when the write fails', async () => {
    vi.mocked(services.writeTagValue).mockRejectedValue(new ApiError('Tag is read-only', { status: 403 }))
    const { result } = renderHookWithProviders(() => useTagWriter('p1', 'designer'))
    let ok: boolean | undefined
    await act(async () => {
      ok = await result.current('t1', true)
    })
    expect(ok).toBe(false)
    expect(toastError).toHaveBeenCalledWith('Tag is read-only')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('resolves false without a project', async () => {
    const { result } = renderHookWithProviders(() => useTagWriter(undefined, 'designer'))
    await expect(result.current('t1', 1)).resolves.toBe(false)
    expect(services.writeTagValue).not.toHaveBeenCalled()
  })
})
