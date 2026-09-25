import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { screensApi, type SaveScreenDesignPayload } from '@/api/screens.api'
import { widgetKeys } from '@/features/widgets/use-widgets'
import type { ScreenPayload } from './screen.types'

export type { SaveScreenDesignPayload }

export const screenKeys = {
  all: ['screens'] as const,
  project: (projectId: string) => ['screens', 'project', projectId] as const,
  detail: (id: string) => ['screens', id] as const,
}

export function useProjectScreens(projectId?: string) {
  return useQuery({
    queryKey: screenKeys.project(projectId ?? ''),
    queryFn: () => screensApi.listByProject(projectId!),
    enabled: Boolean(projectId),
  })
}

export function useScreen(screenId?: string) {
  return useQuery({
    queryKey: screenKeys.detail(screenId ?? ''),
    queryFn: () => screensApi.get(screenId!),
    enabled: Boolean(screenId),
  })
}

export function useScreenMutations() {
  const queryClient = useQueryClient()
  const refresh = (projectId?: string) =>
    queryClient.invalidateQueries({ queryKey: projectId ? screenKeys.project(projectId) : screenKeys.all })

  const create = useMutation({
    mutationFn: (payload: ScreenPayload) => screensApi.create(payload),
    onSuccess: (screen) => void refresh(screen.projectId),
  })
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<ScreenPayload> }) => screensApi.update(id, payload),
    onSuccess: (screen) => {
      queryClient.setQueryData(screenKeys.detail(screen.id), screen)
      void refresh(screen.projectId)
    },
  })
  const saveDesign = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: SaveScreenDesignPayload }) =>
      screensApi.saveDesign(id, payload),
    onSuccess: (screen) => {
      queryClient.setQueryData(screenKeys.detail(screen.id), screen)
      queryClient.setQueryData(widgetKeys.screen(screen.id), screen.widgets)
      void refresh(screen.projectId)
    },
  })
  const uploadImage = useMutation({
    mutationFn: ({ id, image }: { id: string; image: File }) => screensApi.uploadImage(id, image),
  })

  return { create, update, saveDesign, uploadImage }
}
