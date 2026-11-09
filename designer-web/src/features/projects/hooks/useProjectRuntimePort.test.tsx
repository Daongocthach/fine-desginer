import { act, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderHookWithProviders } from '@/test/render'
import { projectKeys } from '../projects.keys'
import * as services from '../services'
import type { Project, ProjectRuntimePortConfig } from '../types'
import { useProjectRuntimePort, useSetProjectRuntimePort } from './useProjectRuntimePort'

vi.mock('../services', () => ({
  getRuntimePort: vi.fn(),
  setRuntimePort: vi.fn(),
}))

const sampleProject = { id: 'p1', name: 'Factory Line 1', runtimePort: 9001 } as Project

describe('useProjectRuntimePort', () => {
  it('queries the runtime port config for a project', async () => {
    const config: ProjectRuntimePortConfig = { runtimePort: 9001, first: 9001, last: 9050 }
    vi.mocked(services.getRuntimePort).mockResolvedValue(config)

    const { result } = renderHookWithProviders(() => useProjectRuntimePort('p1'))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(services.getRuntimePort).toHaveBeenCalledWith('p1', expect.anything())
    expect(result.current.data).toEqual(config)
  })

  it('updates the runtime port and invalidates project detail and list', async () => {
    const updatedConfig: ProjectRuntimePortConfig = { runtimePort: 9005, first: 9001, last: 9050 }
    vi.mocked(services.setRuntimePort).mockResolvedValue(updatedConfig)

    const { result, queryClient } = renderHookWithProviders(() => useSetProjectRuntimePort('p1'))
    queryClient.setQueryData(projectKeys.detail('p1'), sampleProject)
    queryClient.setQueryData(projectKeys.list(), [sampleProject])

    await act(async () => {
      await result.current.mutateAsync({ port: 9005 })
    })

    expect(services.setRuntimePort).toHaveBeenCalledWith('p1', 9005)
    expect(queryClient.getQueryData(projectKeys.runtimePort('p1'))).toEqual(updatedConfig)
    expect(queryClient.getQueryData<Project>(projectKeys.detail('p1'))?.runtimePort).toBe(9005)
    expect(queryClient.getQueryState(projectKeys.detail('p1'))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(projectKeys.list())?.isInvalidated).toBe(true)
  })
})
