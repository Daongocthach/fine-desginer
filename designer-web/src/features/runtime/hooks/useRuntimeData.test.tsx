import { act } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/common/components/ui/sonner'
import { ApiError } from '@/services/api/api-error'
import { renderHookWithProviders } from '@/test/render'
import * as runtimeService from '../services/runtime.service'
import { useRuntimeTagWriter } from './useRuntimeData'

vi.mock('../services/runtime.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/runtime.service')>()),
  writeRuntimeTagValue: vi.fn(),
}))
vi.mock('@/common/components/ui/sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}))

async function write(hook: () => (tagId: string, value: number | boolean | string) => Promise<boolean>) {
  const { result } = renderHookWithProviders(hook)
  let ok: boolean | undefined
  await act(async () => {
    ok = await result.current('t1', 42)
  })
  return ok
}

describe('useRuntimeTagWriter', () => {
  beforeEach(() => vi.clearAllMocks())

  it('writes with the release on screen and resolves true', async () => {
    vi.mocked(runtimeService.writeRuntimeTagValue).mockResolvedValue({ tagId: 't1', value: 42 } as never)
    const ok = await write(() => useRuntimeTagWriter('p1', 'runtime', 'rel-1'))
    expect(ok).toBe(true)
    expect(runtimeService.writeRuntimeTagValue).toHaveBeenCalledWith(
      'p1',
      'runtime',
      { tagId: 't1', value: 42 },
      'rel-1',
    )
    expect(toast.success).toHaveBeenCalledTimes(1)
  })

  it('resolves false and toasts the error on failure', async () => {
    vi.mocked(runtimeService.writeRuntimeTagValue).mockRejectedValue(new ApiError('Forbidden', { status: 403 }))
    const onOutdated = vi.fn()
    const ok = await write(() => useRuntimeTagWriter('p1', 'runtime', 'rel-1', onOutdated))
    expect(ok).toBe(false)
    expect(toast.error).toHaveBeenCalledWith('Forbidden')
    expect(onOutdated).not.toHaveBeenCalled()
  })

  it('calls onOutdated when another release is active', async () => {
    vi.mocked(runtimeService.writeRuntimeTagValue).mockRejectedValue(
      new ApiError('Outdated', { status: 409, code: 'RELEASE_OUTDATED' }),
    )
    const onOutdated = vi.fn()
    const ok = await write(() => useRuntimeTagWriter('p1', 'runtime', 'rel-1', onOutdated))
    expect(ok).toBe(false)
    expect(onOutdated).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(toast.error).not.toHaveBeenCalledWith('Outdated')
  })

  it('resolves false without a project', async () => {
    const ok = await write(() => useRuntimeTagWriter(undefined, 'runtime'))
    expect(ok).toBe(false)
    expect(runtimeService.writeRuntimeTagValue).not.toHaveBeenCalled()
  })
})
