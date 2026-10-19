import { api, withQuery } from '@/services/api'
import type {
  AiTranslationPayload,
  AiTranslationResult,
  GlossaryTranslatePayload,
  GlossaryTranslateResult,
  PaginatedTranslations,
  ProjectGlossaryTerm,
  ProjectLanguage,
  ProjectLanguageInput,
  StarterGlossaryResult,
  TranslationInput,
  WidgetTranslation,
} from '../types'

export function listProjectLanguages(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectLanguage[]>(`/projects/${projectId}/languages`, { signal })
}

/** Replaces the language list; exactly one language is the default. */
export function putProjectLanguages(projectId: string, languages: ProjectLanguageInput[]) {
  return api.put<ProjectLanguage[]>(`/projects/${projectId}/languages`, { languages })
}

export function listProjectGlossary(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectGlossaryTerm[]>(`/projects/${projectId}/glossary`, { signal })
}

/** Replaces the whole glossary; the server keeps only texts of the project's languages. */
export function putProjectGlossary(projectId: string, terms: ProjectGlossaryTerm[]) {
  return api.put<ProjectGlossaryTerm[]>(`/projects/${projectId}/glossary`, { terms })
}

/** Adds the starter terms the project does not have yet. */
export function addStarterGlossary(projectId: string) {
  return api.post<StarterGlossaryResult>(`/projects/${projectId}/glossary/starter`, {})
}

/** AI translation of glossary texts; the result is not stored. */
export function translateGlossary(projectId: string, payload: GlossaryTranslatePayload) {
  return api.post<GlossaryTranslateResult>(`/projects/${projectId}/glossary/translate`, payload)
}

export function listTranslations(projectId: string, page = 1, pageSize = 50, signal?: AbortSignal) {
  return api.get<PaginatedTranslations>(withQuery(`/projects/${projectId}/translations`, { page, pageSize }), {
    signal,
  })
}

/** Every translation of the project, across all pages. */
export async function listAllTranslations(projectId: string, signal?: AbortSignal) {
  const items: WidgetTranslation[] = []
  let page = 1
  while (true) {
    const result = await listTranslations(projectId, page, 200, signal)
    items.push(...result.items.flatMap((field) => field.translations))
    if (!result.hasNextPage) return items
    page = result.page + 1
  }
}

export function putTranslations(projectId: string, translations: TranslationInput[]) {
  return api.put<{ updated: number }>(`/projects/${projectId}/translations`, { translations })
}

export function aiTranslate(projectId: string, payload: AiTranslationPayload) {
  return api.post<AiTranslationResult>(`/projects/${projectId}/translations/ai`, payload)
}
