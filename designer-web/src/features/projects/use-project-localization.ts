import { useMemo } from 'react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectLocalizationApi } from '@/api/project-localization.api'
import { widgetsApi } from '@/api/widgets.api'
import type { DesignerWidget } from '@/features/designer/designer.types'
import { useProjectScreens } from '@/features/screens/use-screens'
import { widgetKeys } from '@/features/widgets/use-widgets'
import type { AiTranslationPayload, ProjectLanguageInput, TranslationInput } from './project-localization.types'

export const projectLocalizationKeys = {
  all: (projectId: string) => ['projects', projectId, 'localization'] as const,
  languages: (projectId: string) => ['projects', projectId, 'localization', 'languages'] as const,
  translations: (projectId: string) => ['projects', projectId, 'localization', 'translations'] as const,
}

export function useProjectLanguages(projectId?: string) {
  return useQuery({
    queryKey: projectLocalizationKeys.languages(projectId ?? ''),
    queryFn: () => projectLocalizationApi.languages(projectId!),
    enabled: Boolean(projectId),
  })
}

export function useProjectTranslations(projectId?: string) {
  return useQuery({
    queryKey: projectLocalizationKeys.translations(projectId ?? ''),
    queryFn: () => projectLocalizationApi.translations(projectId!),
    enabled: Boolean(projectId),
  })
}

export function useProjectLocalizationWidgets(projectId?: string) {
  const screensQuery = useProjectScreens(projectId)
  const screens = useMemo(() => screensQuery.data ?? [], [screensQuery.data])
  const widgetQueries = useQueries({
    queries: screens.map((screen) => ({
      queryKey: widgetKeys.screen(screen.id),
      queryFn: () => widgetsApi.listByScreen(screen.id),
      enabled: Boolean(projectId),
    })),
  })
  const data = useMemo(
    () =>
      screens.flatMap((screen, index) =>
        (widgetQueries[index]?.data ?? []).map((widget: DesignerWidget) => ({
          screen: { id: screen.id, name: screen.name },
          widget,
        })),
      ),
    [screens, widgetQueries],
  )
  return {
    data,
    isLoading: screensQuery.isLoading || widgetQueries.some((query) => query.isLoading),
    error: screensQuery.error ?? widgetQueries.find((query) => query.error)?.error ?? null,
    refetch: async () => {
      await screensQuery.refetch()
      await Promise.all(widgetQueries.map((query) => query.refetch()))
    },
  }
}

export function useProjectLocalizationMutations(projectId: string) {
  const queryClient = useQueryClient()
  const refreshTranslations = () =>
    queryClient.invalidateQueries({ queryKey: projectLocalizationKeys.translations(projectId) })

  const putLanguages = useMutation({
    mutationFn: (languages: ProjectLanguageInput[]) => projectLocalizationApi.putLanguages(projectId, languages),
    onSuccess: (languages) => {
      queryClient.setQueryData(projectLocalizationKeys.languages(projectId), languages)
      void queryClient.invalidateQueries({ queryKey: ['widgets'] })
      void refreshTranslations()
    },
  })
  const putTranslations = useMutation({
    mutationFn: (translations: TranslationInput[]) => projectLocalizationApi.putTranslations(projectId, translations),
    onSuccess: refreshTranslations,
  })
  const aiTranslate = useMutation({
    mutationFn: (payload: AiTranslationPayload) => projectLocalizationApi.aiTranslate(projectId, payload),
    onSuccess: refreshTranslations,
  })

  return { putLanguages, putTranslations, aiTranslate }
}
