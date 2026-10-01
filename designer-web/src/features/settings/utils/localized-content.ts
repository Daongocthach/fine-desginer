import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/i18n/config'

/**
 * Long-form content (help articles, legal documents) written once per UI language.
 * It lives next to the pages that show it, so it is only downloaded with those pages.
 */
export type LocalizedContent<T> = Record<SupportedLanguage, T>

/** Content in the current UI language, falling back to the default language. */
export function pickLocalized<T>(content: LocalizedContent<T>, language: string | undefined): T {
  const match = SUPPORTED_LANGUAGES.find((lang) => language?.startsWith(lang.code))
  return content[match?.code ?? SUPPORTED_LANGUAGES[0].code]
}
