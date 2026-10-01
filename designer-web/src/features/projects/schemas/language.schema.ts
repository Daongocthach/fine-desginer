import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { requiredText } from '@/utils/schema.utils'
import { normalizeLocale } from '../utils/project-localization.utils'

/** Same pattern as ProjectLanguageDto on the server. */
const LOCALE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/

function isValidLocale(locale: string) {
  const normalized = normalizeLocale(locale)
  return Boolean(normalized) && LOCALE_PATTERN.test(normalized)
}

/** A custom project language; the locale must be valid and not used by the project yet. */
export function createLanguageSchema(existingLocales: ReadonlySet<string>) {
  return z.object({
    locale: requiredText(35)
      .refine(isValidLocale, { message: validationMessage('localization.validation.invalidLocale') })
      .refine((locale) => !existingLocales.has(normalizeLocale(locale).toLowerCase()), {
        message: validationMessage('localization.validation.duplicateLocale'),
      }),
    displayName: requiredText(100),
  })
}

export type LanguageFormValues = z.input<ReturnType<typeof createLanguageSchema>>
