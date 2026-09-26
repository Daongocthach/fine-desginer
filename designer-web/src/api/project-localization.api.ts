import type {
  AiTranslationPayload,
  AiTranslationResult,
  PaginatedTranslations,
  ProjectLanguage,
  ProjectLanguageInput,
  TranslationInput,
} from '@/features/projects/project-localization.types'
import { httpClient } from './http-client'

export const projectLocalizationApi = {
  languages: (projectId: string) => httpClient<ProjectLanguage[]>(`/projects/${projectId}/languages`),
  putLanguages: (projectId: string, languages: ProjectLanguageInput[]) =>
    httpClient<ProjectLanguage[]>(`/projects/${projectId}/languages`, {
      method: 'PUT',
      body: JSON.stringify({ languages }),
    }),
  translations: (projectId: string, page = 1, pageSize = 50) => {
    const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    return httpClient<PaginatedTranslations>(`/projects/${projectId}/translations?${query}`)
  },
  putTranslations: (projectId: string, translations: TranslationInput[]) =>
    httpClient<{ updated: number }>(`/projects/${projectId}/translations`, {
      method: 'PUT',
      body: JSON.stringify({ translations }),
    }),
  aiTranslate: (projectId: string, payload: AiTranslationPayload) =>
    httpClient<AiTranslationResult>(`/projects/${projectId}/translations/ai`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
}
