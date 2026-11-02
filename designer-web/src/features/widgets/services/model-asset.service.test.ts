import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '@/services/api'
import { useModelUploadStore } from '../stores/model-upload.store'
import { uploadModelAsset } from './model-asset.service'

vi.mock('@/services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api')>()
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }
})

const MB = 1024 * 1024
const asset = { id: 'a1', url: '/uploads/a.glb', name: 'big.glb' }
const base = '/projects/p1/assets/models'
const uploadPath = `${base}/uploads/u1`

function fileOf(size: number) {
  return {
    name: 'big.glb',
    size,
    slice: (start: number, end: number) => new Blob([`${start}-${end}`]),
  } as unknown as File
}

describe('uploadModelAsset', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.post).mockReset()
    vi.mocked(api.put).mockReset()
  })

  it('sends a small file in one request, counted as a running upload until it ends', async () => {
    vi.mocked(api.post).mockResolvedValue(asset)
    const upload = uploadModelAsset('p1', fileOf(MB))
    expect(useModelUploadStore.getState().activeUploads).toBe(1)
    await expect(upload).resolves.toBe(asset)
    expect(useModelUploadStore.getState().activeUploads).toBe(0)
    expect(api.post).toHaveBeenCalledWith(base, expect.any(FormData))
    expect(api.put).not.toHaveBeenCalled()
  })

  it('sends a large file in chunks, retries a proxy 502 and polls until the model is stored', async () => {
    vi.useFakeTimers()
    try {
      vi.mocked(api.post)
        .mockResolvedValueOnce({ uploadId: 'u1', chunkSize: 32 * MB, chunkCount: 2 })
        .mockRejectedValueOnce(new ApiError('Bad gateway', { status: 524 }))
        .mockResolvedValueOnce({ status: 'processing' })
      vi.mocked(api.put)
        .mockRejectedValueOnce(new ApiError('Bad gateway', { status: 502 }))
        .mockResolvedValue(null)
      vi.mocked(api.get)
        .mockRejectedValueOnce(new ApiError('Bad gateway', { status: 502 }))
        .mockResolvedValueOnce({ status: 'processing' })
        .mockResolvedValueOnce({ status: 'done', asset })
      const progress = vi.fn()

      const upload = uploadModelAsset('p1', fileOf(40 * MB), 'high', progress)
      await vi.runAllTimersAsync()

      await expect(upload).resolves.toBe(asset)
      expect(api.post).toHaveBeenNthCalledWith(2, `${uploadPath}/complete`, { quality: 'high' })
      expect(api.post).toHaveBeenCalledTimes(3)
      expect(vi.mocked(api.put).mock.calls.map(([path]) => path)).toEqual([
        `${uploadPath}/chunks/0`,
        `${uploadPath}/chunks/0`,
        `${uploadPath}/chunks/1`,
      ])
      expect(api.get).toHaveBeenCalledTimes(3)
      expect(progress.mock.calls.map(([sent]) => sent)).toEqual([0, 0.5, 1])
    } finally {
      vi.useRealTimers()
    }
  })

  it('stops polling immediately when cancelled during conversion', async () => {
    vi.useFakeTimers()
    try {
      vi.mocked(api.post)
        .mockResolvedValueOnce({ uploadId: 'u1', chunkSize: 32 * MB, chunkCount: 2 })
        .mockResolvedValueOnce({ status: 'processing' })
      vi.mocked(api.put).mockResolvedValue(null)
      const controller = new AbortController()
      const upload = uploadModelAsset('p1', fileOf(40 * MB), 'medium', undefined, controller.signal)
      const assertion = expect(upload).rejects.toThrow()
      await vi.advanceTimersByTimeAsync(0)
      controller.abort()
      await assertion
      await vi.runAllTimersAsync()
      expect(api.get).not.toHaveBeenCalled()
      expect(useModelUploadStore.getState().activeUploads).toBe(0)
      expect(api.put).toHaveBeenCalledWith(`${uploadPath}/chunks/0`, expect.any(FormData), {
        signal: controller.signal,
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('stops on the error of a failed conversion', async () => {
    vi.useFakeTimers()
    try {
      vi.mocked(api.post)
        .mockResolvedValueOnce({ uploadId: 'u1', chunkSize: 32 * MB, chunkCount: 2 })
        .mockResolvedValueOnce({ status: 'processing' })
      vi.mocked(api.put).mockResolvedValue(null)
      vi.mocked(api.get).mockRejectedValue(new ApiError('The CAD file could not be converted', { status: 422 }))

      const upload = uploadModelAsset('p1', fileOf(40 * MB))
      const assertion = expect(upload).rejects.toThrow('The CAD file could not be converted')
      await vi.runAllTimersAsync()
      await assertion
      expect(api.get).toHaveBeenCalledTimes(1)
      expect(useModelUploadStore.getState().activeUploads).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})
