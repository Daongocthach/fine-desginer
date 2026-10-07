import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { projectKeys } from '@/features/projects/projects.keys'
import { screenKeys } from '@/features/screens/screens.keys'
import { tagKeys, tagValueKeys } from '@/features/tags/tags.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { ApiError } from '@/services/api'
import { renderHookWithProviders } from '@/test/render'
import { datasourceKeys } from '../datasources.keys'
import * as services from '../services'
import type { Datasource } from '../types'
import { useCreateDatasource, useDeleteDatasource } from './useDatasourceMutations'

vi.mock('../services', () => ({
  createDatasource: vi.fn(),
  testDatasourceConnection: vi.fn(),
  deleteDatasource: vi.fn(),
  updateDatasource: vi.fn(),
}))

const created: Datasource = { id: 'ds-1', projectId: 'p1', externalId: 'opc_ua-1', name: 'Line 1', type: 'OPC_UA' }
const payload = { name: 'Line 1', externalId: 'opc_ua-1', type: 'OPC_UA', config: { endpoint: 'opc.tcp://plc:4840' } }

describe('useCreateDatasource', () => {
  beforeEach(() => {
    vi.mocked(services.createDatasource).mockResolvedValue(created)
  })

  it('reports a failed connection test without failing the create', async () => {
    vi.mocked(services.testDatasourceConnection).mockRejectedValue(new ApiError('PLC offline', { status: 502 }))
    const { result, queryClient } = renderHookWithProviders(() => useCreateDatasource('p1'))
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    let outcome: Awaited<ReturnType<typeof result.current.mutateAsync>> | undefined
    await act(async () => {
      outcome = await result.current.mutateAsync(payload)
    })

    expect(outcome).toEqual({ datasource: created, test: { kind: 'failed', message: 'PLC offline' } })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    // The new connection must show up in the list even though the test failed.
    expect(invalidate).toHaveBeenCalledWith({ queryKey: datasourceKeys.project('p1') })
    expect(services.createDatasource).toHaveBeenCalledWith('p1', payload)
    expect(services.testDatasourceConnection).toHaveBeenCalledWith('p1', 'ds-1')
  })

  it('distinguishes an unreachable server from an unsupported protocol', async () => {
    vi.mocked(services.testDatasourceConnection)
      .mockResolvedValueOnce({ connected: false, supported: true, message: 'timeout' })
      .mockResolvedValueOnce({ connected: false, supported: false, message: '' })
    const { result } = renderHookWithProviders(() => useCreateDatasource('p1'))

    await act(async () => {
      await expect(result.current.mutateAsync(payload)).resolves.toMatchObject({
        test: { kind: 'unreachable', message: 'timeout' },
      })
      await expect(result.current.mutateAsync(payload)).resolves.toMatchObject({ test: { kind: 'unsupported' } })
    })
  })

  it('fails and skips the test when the connection could not be created', async () => {
    vi.mocked(services.createDatasource).mockRejectedValue(new ApiError('Tên đã tồn tại', { status: 409 }))
    const { result } = renderHookWithProviders(() => useCreateDatasource('p1'))

    await act(async () => {
      await expect(result.current.mutateAsync(payload)).rejects.toThrow('Tên đã tồn tại')
    })
    expect(services.testDatasourceConnection).not.toHaveBeenCalled()
  })
})

describe('useDeleteDatasource', () => {
  it('refreshes every cache that held the deleted tags and bindings', async () => {
    vi.mocked(services.deleteDatasource).mockResolvedValue(created)
    const { result, queryClient } = renderHookWithProviders(() => useDeleteDatasource('p1'))
    queryClient.setQueryData(datasourceKeys.usage('p1', 'ds-1'), { projects: [] })
    // Another project's connection list must not be touched.
    queryClient.setQueryData(datasourceKeys.list('p2'), [])
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    await act(async () => {
      await result.current.mutateAsync({ id: 'ds-1', force: true })
    })

    expect(services.deleteDatasource).toHaveBeenCalledWith('p1', 'ds-1', true)
    const invalidated = invalidate.mock.calls.map(([filters]) => filters?.queryKey)
    expect(invalidated).toEqual(
      expect.arrayContaining([
        datasourceKeys.project('p1'),
        tagKeys.all,
        tagValueKeys.all,
        projectKeys.all,
        widgetKeys.all,
        screenKeys.all,
      ]),
    )
    expect(invalidated).not.toContainEqual(datasourceKeys.all)
    expect(queryClient.getQueryState(datasourceKeys.list('p2'))?.isInvalidated).toBe(false)
    expect(queryClient.getQueryData(datasourceKeys.usage('p1', 'ds-1'))).toBeUndefined()
  })
})
