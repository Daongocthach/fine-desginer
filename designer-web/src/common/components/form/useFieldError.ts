import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { translateValidationMessage } from '@/i18n/validation'

interface ErrorLike {
  message?: string
}

/**
 * Returns a function that turns a react-hook-form field error into display
 * text in the current language: `error={fieldError(errors.name)}`.
 */
export function useFieldError() {
  const { t } = useTranslation()
  return useCallback((error: ErrorLike | undefined) => translateValidationMessage(t, error?.message), [t])
}
