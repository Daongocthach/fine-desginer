import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectKeys } from '@/features/projects/projects.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { screenKeys } from '../screens.keys'
import { listScreenWidgets } from '@/features/widgets/services'
import { createWidgetId } from '@/features/widgets/utils/widget-model.utils'
import {
  createScreen,
  deleteScreen,
  getScreen,
  listProjectScreens,
  saveScreenDesign,
  updateScreen,
  uploadScreenImage,
  uploadScreenVideo,
} from '../services'
import type { SaveScreenDesignPayload, Screen, ScreenPayload } from '../types'

export function useProjectScreens(projectId?: string) {
  return useQuery({
    queryKey: screenKeys.project(projectId ?? ''),
    queryFn: ({ signal }) => listProjectScreens(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

/** Refresh options of one screen query observer (the designer polls the design version). */
export interface ScreenQueryOptions {
  refetchInterval?: number
  refetchOnMount?: boolean | 'always'
  refetchOnWindowFocus?: boolean
}

export function useScreen(screenId?: string, options: ScreenQueryOptions = {}) {
  return useQuery({
    queryKey: screenKeys.detail(screenId ?? ''),
    queryFn: ({ signal }) => getScreen(screenId ?? '', signal),
    enabled: Boolean(screenId),
    ...options,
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
      queryClient.setQueryData(screenKeys.detail(screen.id), screen)
      queryClient.setQueryData(widgetKeys.screen(screen.id), [])
      queryClient.setQueryData<Screen[]>(screenKeys.project(screen.projectId), (old) => {
        if (!old) return [screen]
        if (old.some((item) => item.id === screen.id)) return old
        return [...old, screen]
      })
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

export function useUploadScreenVideo() {
  return useMutation({
    mutationFn: ({ id, video }: { id: string; video: File }) => uploadScreenVideo(id, video),
  })
}

export function useDeleteScreen() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (screen: Pick<Screen, 'id' | 'projectId'>) => deleteScreen(screen.id),
    onSuccess: (_result, screen) => {
      queryClient.removeQueries({ queryKey: screenKeys.detail(screen.id) })
      queryClient.removeQueries({ queryKey: widgetKeys.screen(screen.id) })
      void queryClient.invalidateQueries({ queryKey: screenKeys.project(screen.projectId) })
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}

/**
 * Copies a screen with all its widgets, bindings and actions. Widget ids are
 * new; parent links and popup targets inside the screen point to the copies.
 */
export function useDuplicateScreen() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ source, name }: { source: Screen; name: string }) => {
      const widgets = await listScreenWidgets(source.id)
      const copy = await createScreen({
        projectId: source.projectId,
        name,
        description: source.description ?? undefined,
        type: source.type,
        width: source.width,
        height: source.height,
        isStartup: false,
        background: source.background ?? undefined,
        config: source.config,
      })
      const idMap = new Map(widgets.map((widget) => [widget.id, createWidgetId()]))
      const savedDesign = await saveScreenDesign(copy.id, {
        widgets: widgets.map((widget) => ({
          id: idMap.get(widget.id),
          name: widget.name || widget.type,
          type: widget.type.toUpperCase(),
          parentWidgetId: widget.parentWidgetId ? (idMap.get(widget.parentWidgetId) ?? null) : null,
          position: {
            x: widget.x,
            y: widget.y,
            width: widget.width,
            height: widget.height,
            rotation: widget.rotation,
            zIndex: widget.zIndex,
          },
          visible: widget.visible,
          locked: widget.locked,
          config: widget.config,
          bindings: (widget.bindings ?? [])
            .filter((binding) => binding.tagId && binding.property)
            .map((binding) => ({
              tagId: binding.tagId as string,
              property: binding.property as string,
              bindingType: binding.bindingType ?? 'READ',
              config: binding.config ?? binding.transform ?? {},
              expression: binding.expression,
            })),
          actions: (widget.actions ?? [])
            .filter((action) => action.event && (action.action || action.type))
            .map((action) => ({
              event: action.event as string,
              action: (action.action ?? action.type) as string,
              // Popups of the copied screen are opened in the copy.
              target: action.target ? (idMap.get(action.target) ?? action.target) : undefined,
              config: action.config ?? {},
            })),
        })),
      })
      queryClient.setQueryData(screenKeys.detail(copy.id), copy)
      queryClient.setQueryData(widgetKeys.screen(copy.id), savedDesign.widgets)
      return copy
    },
    onSuccess: (screen) => {
      queryClient.setQueryData<Screen[]>(screenKeys.project(screen.projectId), (old) => {
        if (!old) return [screen]
        if (old.some((item) => item.id === screen.id)) return old
        return [...old, screen]
      })
      void queryClient.invalidateQueries({ queryKey: screenKeys.project(screen.projectId) })
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}
