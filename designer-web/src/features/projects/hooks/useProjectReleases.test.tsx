import { act, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderHookWithProviders } from '@/test/render'
import { projectKeys } from '../projects.keys'
import * as services from '../services'
import type { ProjectRelease } from '../types'
import { useActivateRelease, useReleaseBuild } from './useProjectReleases'

vi.mock('../services', () => ({
  getProjectRelease: vi.fn(),
  activateProjectRelease: vi.fn(),
}))

const release = (status: ProjectRelease['status'], extra: Partial<ProjectRelease> = {}) =>
  ({
    id: 'r1',
    projectId: 'p1',
    version: '1.0.3',
    status,
    active: status === 'READY',
    buildError: null,
    ...extra,
  }) as ProjectRelease

describe('release hooks', () => {
  it('reports a build only when it is READY, then refreshes the project', async () => {
    vi.mocked(services.getProjectRelease)
      .mockResolvedValueOnce(release('QUEUED'))
      .mockResolvedValueOnce(release('BUILDING'))
      .mockResolvedValue(release('READY'))
    const onSettled = vi.fn()
    const { result, queryClient } = renderHookWithProviders(() => useReleaseBuild('p1', 'r1', onSettled))
    queryClient.setQueryData(projectKeys.list(), [])
    await waitFor(() => expect(result.current.release?.status).toBe('QUEUED'))
    expect(result.current.pending).toBe(true)
    expect(onSettled).not.toHaveBeenCalled()
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1), { timeout: 5000 })
    expect(onSettled).toHaveBeenCalledWith(expect.objectContaining({ status: 'READY' }))
    expect(result.current.pending).toBe(false)
    expect(queryClient.getQueryState(projectKeys.list())?.isInvalidated).toBe(true)
  })

  it('reports a failed build once with its error', async () => {
    vi.mocked(services.getProjectRelease).mockResolvedValue(
      release('FAILED', { buildError: 'Runtime template is not built' }),
    )
    const onSettled = vi.fn()
    const { result, rerender } = renderHookWithProviders(() => useReleaseBuild('p1', 'r1', onSettled))
    await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1))
    rerender()
    expect(onSettled).toHaveBeenCalledTimes(1)
    expect(result.current.release?.buildError).toBe('Runtime template is not built')
  })

  it('rollback refreshes the project, its releases and the list', async () => {
    vi.mocked(services.activateProjectRelease).mockResolvedValue({
      id: 'r0',
      version: '1.0.0',
      status: 'READY',
      active: true,
    })
    const { result, queryClient } = renderHookWithProviders(() => useActivateRelease('p1'))
    queryClient.setQueryData(projectKeys.releases('p1'), [])
    queryClient.setQueryData(projectKeys.list(), [])
    await act(async () => {
      await result.current.mutateAsync('r0')
    })
    expect(services.activateProjectRelease).toHaveBeenCalledWith('p1', 'r0')
    expect(queryClient.getQueryState(projectKeys.releases('p1'))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(projectKeys.list())?.isInvalidated).toBe(true)
  })
})
