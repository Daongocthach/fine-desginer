import { act } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { projectKeys } from '@/features/projects/projects.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { renderHookWithProviders } from '@/test/render'
import { screenKeys } from '../screens.keys'
import * as services from '../services'
import type { SavedScreenDesign } from '../types'
import { useSaveScreenDesign } from './useScreens'

vi.mock('../services', () => ({ saveScreenDesign: vi.fn() }))

const saved = {
  id: 's1',
  projectId: 'p1',
  name: 'Main',
  designVersion: 7,
  widgets: [{ id: 'w1', type: 'TEXT', x: 0, y: 0, width: 10, height: 10, rotation: 0, zIndex: 0, config: {} }],
} as unknown as SavedScreenDesign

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
