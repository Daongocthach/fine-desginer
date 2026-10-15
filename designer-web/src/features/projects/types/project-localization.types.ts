export interface ProjectLanguage {
  id: string
  projectId: string
  locale: string
  displayName: string
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

export type TranslationStatus = 'SOURCE' | 'AI' | 'MANUAL' | 'STALE'

export interface WidgetTranslation {
  id: string
  widgetId: string
  property: string
  locale: string
  value: string
  status: TranslationStatus
  sourceValue: string
  language: { displayName: string; isDefault: boolean }
  screen: { id: string; name: string }
  widget: { id: string; name: string; type: string }
  createdAt: string
  updatedAt: string
}

export interface TranslationField {
  key: string
  widgetId: string
  property: string
  sourceValue: string
  screen: { id: string; name: string }
  widget: { id: string; name: string; type: string }
  translations: WidgetTranslation[]
}

export interface PaginatedTranslations {
  items: TranslationField[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasNextPage: boolean
}

export interface ProjectLanguageInput {
  locale: string
  displayName: string
  isDefault: boolean
}

export interface TranslationInput {
  widgetId: string
  property: string
  locale: string
  value: string
}

export interface AiTranslationPayload {
  targetLocales?: string[]
  model?: string
  overwriteManual?: boolean
}

export interface AiTranslationResult {
  translated: number
  /** Fields AI could not translate this run; retry translates only those. */
  failed?: number
  model: string | null
}
