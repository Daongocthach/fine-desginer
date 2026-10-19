import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { screenKeys } from '@/features/screens/screens.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { projectKeys } from '../projects.keys'
import {
  addStarterGlossary,
  aiTranslate,
  listAllTranslations,
  listProjectGlossary,
  listProjectLanguages,
  listTranslations,
  putProjectGlossary,
  putProjectLanguages,
  putTranslations,
  translateGlossary,
} from '../services'
import type {
  AiTranslationPayload,
  GlossaryTranslatePayload,
  ProjectGlossaryTerm,
  ProjectLanguage,
  ProjectLanguageInput,
  TranslationInput,
} from '../types'

/** Project glossary; its texts are resolved for `{t.key}` in widget texts. */
export function useProjectGlossary(projectId?: string) {
  return useQuery({
    queryKey: projectKeys.glossary(projectId ?? ''),
    queryFn: ({ signal }) => listProjectGlossary(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

export function usePutProjectGlossary(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (terms: ProjectGlossaryTerm[]) => putProjectGlossary(projectId, terms),
    onSuccess: (terms) => {
      queryClient.setQueryData(projectKeys.glossary(projectId), terms)
    },
  })
}

export function useProjectLanguages(projectId?: string) {
  return useQuery({
    queryKey: projectKeys.languages(projectId ?? ''),
    queryFn: ({ signal }) => listProjectLanguages(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

/** Every translation of the project, used to localize widgets for a locale. */
export function useProjectTranslations(projectId?: string) {
  return useQuery({
    queryKey: projectKeys.allTranslations(projectId ?? ''),
    queryFn: ({ signal }) => listAllTranslations(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

/** Translation fields page by page, for the translation table. */
export function useInfiniteProjectTranslations(projectId?: string, pageSize = 50) {
  return useInfiniteQuery({
    queryKey: projectKeys.translationPages(projectId ?? '', pageSize),
    queryFn: ({ pageParam, signal }) => listTranslations(projectId ?? '', pageParam, pageSize, signal),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.hasNextPage ? lastPage.page + 1 : undefined),
    enabled: Boolean(projectId),
  })
}

/**
 * Changing the languages (or the default one) changes the texts stored on the
 * widgets, so widget caches are refreshed along with the translations. The
 * screens are refreshed too: their design version changed, which makes an
 * open designer load the new texts instead of saving the old ones back.
 */
export function usePutProjectLanguages(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (languages: ProjectLanguageInput[]) => putProjectLanguages(projectId, languages),
    onSuccess: (languages) => {
      queryClient.setQueryData(projectKeys.languages(projectId), languages)
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: widgetKeys.all }),
        queryClient.invalidateQueries({ queryKey: screenKeys.all }),
        queryClient.invalidateQueries({ queryKey: projectKeys.translations(projectId) }),
      ])
    },
  })
}

export function usePutTranslations(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (translations: TranslationInput[]) => putTranslations(projectId, translations),
    onSuccess: (_result, translations) => {
      // Default-language edits rewrite the widgets' source texts as well.
      const defaultLocale = queryClient
        .getQueryData<ProjectLanguage[]>(projectKeys.languages(projectId))
        ?.find((language) => language.isDefault)?.locale
      const sourceChanged = translations.some((item) => item.locale === defaultLocale)
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: projectKeys.translations(projectId) }),
        sourceChanged ? queryClient.invalidateQueries({ queryKey: widgetKeys.all }) : undefined,
        sourceChanged ? queryClient.invalidateQueries({ queryKey: screenKeys.all }) : undefined,
      ])
    },
  })
}

export function useAddStarterGlossary(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => addStarterGlossary(projectId),
    onSuccess: (result) => {
      queryClient.setQueryData(projectKeys.glossary(projectId), result.terms)
    },
  })
}

export function useTranslateGlossary(projectId: string) {
  return useMutation({
    mutationFn: (payload: GlossaryTranslatePayload) => translateGlossary(projectId, payload),
  })
}

export function useAiTranslate(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: AiTranslationPayload) => aiTranslate(projectId, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: projectKeys.translations(projectId) }),
  })
}
