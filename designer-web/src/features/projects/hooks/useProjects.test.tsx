import { act } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderHookWithProviders } from '@/test/render'
import { projectKeys } from '../projects.keys'
import * as services from '../services'
import type { Project } from '../types'
import { useDeleteProject, usePublishProject } from './useProjects'

vi.mock('../services', () => ({
  publishProject: vi.fn(),
  deleteProject: vi.fn(),
}))

const project = { id: 'p1', name: 'Line 1', publishedVersion: 'v2' } as Project

describe('project mutations', () => {
  it('publishing stores the project and refreshes its publication for runtime', async () => {
    vi.mocked(services.publishProject).mockResolvedValue(project)
    const { result, queryClient } = renderHookWithProviders(() => usePublishProject())
    queryClient.setQueryData(projectKeys.publication('p1'), { version: 'v1' })
    queryClient.setQueryData(projectKeys.list(), [])

    await act(async () => {
      await result.current.mutateAsync('p1')
    })

    expect(queryClient.getQueryData(projectKeys.detail('p1'))).toEqual(project)
    expect(queryClient.getQueryState(projectKeys.publication('p1'))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(projectKeys.list())?.isInvalidated).toBe(true)
  })

  it('deleting drops every cached query of the project', async () => {
    vi.mocked(services.deleteProject).mockResolvedValue(project)
    const { result, queryClient } = renderHookWithProviders(() => useDeleteProject())
    queryClient.setQueryData(projectKeys.detail('p1'), project)
    queryClient.setQueryData(projectKeys.members('p1'), [])

    await act(async () => {
      await result.current.mutateAsync('p1')
    })

    expect(queryClient.getQueryData(projectKeys.detail('p1'))).toBeUndefined()
    expect(queryClient.getQueryData(projectKeys.members('p1'))).toBeUndefined()
  })
})
