import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectKeys } from '@/features/projects/projects.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { screenKeys } from '../screens.keys'
import {
  createScreen,
  getScreen,
  listProjectScreens,
  saveScreenDesign,
  updateScreen,
  uploadScreenImage,
} from '../services'
import type { SaveScreenDesignPayload, ScreenPayload } from '../types'

export function useProjectScreens(projectId?: string) {
  return useQuery({
    queryKey: screenKeys.project(projectId ?? ''),
    queryFn: ({ signal }) => listProjectScreens(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

export function useScreen(screenId?: string) {
  return useQuery({
    queryKey: screenKeys.detail(screenId ?? ''),
    queryFn: ({ signal }) => getScreen(screenId ?? '', signal),
    enabled: Boolean(screenId),
  })
}

/**
 * Screen counts appear on projects, so the project list is refreshed as well.
 * Refetches are not awaited: callers navigate to the new screen right away.
 */
export function useCreateScreen() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ScreenPayload) => createScreen(payload),
    onSuccess: (screen) => {
      void queryClient.invalidateQueries({ queryKey: screenKeys.project(screen.projectId) })
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}

export function useUpdateScreen() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<ScreenPayload> }) => updateScreen(id, payload),
    onSuccess: (screen) => {
      queryClient.setQueryData(screenKeys.detail(screen.id), screen)
      void queryClient.invalidateQueries({ queryKey: screenKeys.project(screen.projectId) })
    },
  })
}

/**
 * Saves a design and seeds the screen and widget caches with the server's
 * copy, so preview and other tabs read what was saved without refetching.
 * The list and translation refetches are not awaited: autosave resolves as
 * soon as the server has stored the design.
 */
export function useSaveScreenDesign() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: SaveScreenDesignPayload }) => saveScreenDesign(id, payload),
    onSuccess: (screen) => {
      queryClient.setQueryData(screenKeys.detail(screen.id), screen)
      queryClient.setQueryData(widgetKeys.screen(screen.id), screen.widgets)
      void queryClient.invalidateQueries({ queryKey: screenKeys.project(screen.projectId) })
      void queryClient.invalidateQueries({ queryKey: projectKeys.translations(screen.projectId) })
    },
  })
}

export function useUploadScreenImage() {
  return useMutation({
    mutationFn: ({ id, image }: { id: string; image: File }) => uploadScreenImage(id, image),
  })
}
