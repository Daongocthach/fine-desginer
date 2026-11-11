import { act } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { projectKeys } from '@/features/projects/projects.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { renderHookWithProviders } from '@/test/render'
import { screenKeys } from '../screens.keys'
import * as services from '../services'
import type { SavedScreenDesign, Screen } from '../types'
import { useCreateScreen, useSaveScreenDesign } from './useScreens'

vi.mock('../services', () => ({ createScreen: vi.fn(), saveScreenDesign: vi.fn() }))

const saved = {
  id: 's1',
  projectId: 'p1',
  name: 'Main',
  designVersion: 7,
  sortOrder: 0,
  groupId: null,
  widgets: [{ id: 'w1', type: 'TEXT', x: 0, y: 0, width: 10, height: 10, rotation: 0, zIndex: 0, config: {} }],
} as unknown as SavedScreenDesign

const createdScreen: Screen = {
  id: 's2',
  projectId: 'p1',
  name: 'New Screen',
  type: 'PAGE',
  width: 1920,
  height: 1080,
  isStartup: false,
  designVersion: 1,
  sortOrder: 0,
  groupId: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

describe('useCreateScreen', () => {
  it('seeds the screen, empty widgets and project screens caches so navigation does not reload', async () => {
    vi.mocked(services.createScreen).mockResolvedValue(createdScreen)
    const { result, queryClient } = renderHookWithProviders(() => useCreateScreen())
    queryClient.setQueryData(projectKeys.all, [])
    queryClient.setQueryData(screenKeys.project('p1'), [])

    await act(async () => {
      await result.current.mutateAsync({
        projectId: 'p1',
        name: 'New Screen',
        width: 1920,
        height: 1080,
      })
    })

    expect(queryClient.getQueryData(screenKeys.detail('s2'))).toEqual(createdScreen)
    expect(queryClient.getQueryData(widgetKeys.screen('s2'))).toEqual([])
    expect(queryClient.getQueryData(screenKeys.project('p1'))).toEqual([createdScreen])
    expect(queryClient.getQueryState(screenKeys.project('p1'))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(projectKeys.all)?.isInvalidated).toBe(true)
  })
})

describe('useSaveScreenDesign', () => {
  it("seeds the screen and widget caches with the server's copy and refreshes translations", async () => {
    vi.mocked(services.saveScreenDesign).mockResolvedValue(saved)
    const { result, queryClient } = renderHookWithProviders(() => useSaveScreenDesign())
    queryClient.setQueryData(projectKeys.allTranslations('p1'), [])
    queryClient.setQueryData(screenKeys.project('p1'), [])

    await act(async () => {
      await result.current.mutateAsync({ id: 's1', payload: { widgets: [] } })
    })

    expect(queryClient.getQueryData(screenKeys.detail('s1'))).toEqual(saved)
    expect(queryClient.getQueryData(widgetKeys.screen('s1'))).toEqual(saved.widgets)
    expect(queryClient.getQueryState(projectKeys.allTranslations('p1'))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(screenKeys.project('p1'))?.isInvalidated).toBe(true)
  })
})
