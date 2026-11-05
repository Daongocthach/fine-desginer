import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHookWithProviders } from '@/test/render'
import * as runtimeService from '../services/runtime.service'
import {
  useCreateRuntimeBackup,
  useDeleteRuntimeBackup,
  useRuntimeDatabase,
  useRuntimeTableData,
} from './useRuntimeAdmin'

vi.mock('../services/runtime.service', () => ({
  getRuntimeDatabase: vi.fn(),
  createRuntimeBackup: vi.fn(),
  deleteRuntimeBackup: vi.fn(),
  getRuntimeTableData: vi.fn(),
}))

describe('Runtime Admin Database Hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('useRuntimeDatabase', () => {
    it('fetches runtime database info', async () => {
      const mockDb = {
        exists: true,
        fileName: 'runtime.db',
        sizeBytes: 1024,
        walSizeBytes: 0,
        schemaVersion: 1,
        createdAt: '2026-03-30T10:00:00Z',
        tables: [{ name: 'users', rowCount: 1 }],
        backups: [],
      }
      vi.mocked(runtimeService.getRuntimeDatabase).mockResolvedValue(mockDb)

      const { result } = renderHookWithProviders(() => useRuntimeDatabase('p1'))

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual(mockDb)
      expect(runtimeService.getRuntimeDatabase).toHaveBeenCalledWith('p1', expect.anything())
    })
  })

  describe('useCreateRuntimeBackup', () => {
    it('calls createRuntimeBackup service mutation', async () => {
      const mockBackup = {
        fileName: 'runtime-20260330-100000.db',
        sizeBytes: 1024,
        createdAt: '2026-03-30T10:00:00Z',
      }
      vi.mocked(runtimeService.createRuntimeBackup).mockResolvedValue(mockBackup)

      const { result } = renderHookWithProviders(() => useCreateRuntimeBackup('p1'))

      let res
      await act(async () => {
        res = await result.current.mutateAsync()
      })

      expect(res).toEqual(mockBackup)
      expect(runtimeService.createRuntimeBackup).toHaveBeenCalledWith('p1')
    })
  })

  describe('useDeleteRuntimeBackup', () => {
    it('calls deleteRuntimeBackup service mutation', async () => {
      vi.mocked(runtimeService.deleteRuntimeBackup).mockResolvedValue(null)

      const { result } = renderHookWithProviders(() => useDeleteRuntimeBackup('p1'))

      await act(async () => {
        await result.current.mutateAsync('runtime-20260330-100000.db')
      })

      expect(runtimeService.deleteRuntimeBackup).toHaveBeenCalledWith(
        'p1',
        'runtime-20260330-100000.db',
      )
    })
  })

  describe('useRuntimeTableData', () => {
    it('fetches table rows when enabled', async () => {
      const mockTableData = {
        columns: ['id', 'name'],
        rows: [['1', 'admin']],
        total: 1,
      }
      vi.mocked(runtimeService.getRuntimeTableData).mockResolvedValue(mockTableData)

      const { result } = renderHookWithProviders(() =>
        useRuntimeTableData('p1', 'users', { offset: 0, limit: 50 }, true),
      )

      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual(mockTableData)
      expect(runtimeService.getRuntimeTableData).toHaveBeenCalledWith(
        'p1',
        'users',
        {
          offset: 0,
          limit: 50,
        },
        expect.anything(),
      )
    })

    it('does not fetch when enabled is false', () => {
      const { result } = renderHookWithProviders(() =>
        useRuntimeTableData('p1', 'users', { offset: 0, limit: 50 }, false),
      )

      expect(result.current.isPending).toBe(true)
      expect(result.current.fetchStatus).toBe('idle')
      expect(runtimeService.getRuntimeTableData).not.toHaveBeenCalled()
    })
  })
})
