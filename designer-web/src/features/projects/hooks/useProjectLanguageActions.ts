import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { ApiError, getErrorMessage } from '@/services/api'
import type { ProjectLanguage, ProjectLanguageInput } from '../types'
import { normalizeLocale } from '../utils/project-localization.utils'
import { useAiTranslate, usePutProjectLanguages } from './useProjectLocalization'
import { confirmDialog } from '@/common/components/feedback'

/** "Screen › Widget (CLICK)" for each SET_LANGUAGE action that blocks the removal. */
function languageUsageList(error: ApiError): string {
  const usages = Array.isArray(error.data.usages) ? (error.data.usages as Record<string, unknown>[]) : []
  return usages
    .map((usage) => [usage.screenName, usage.widgetName].filter(Boolean).join(' › ') + ` (${String(usage.event)})`)
    .join('; ')
}

function toInput({ locale, displayName, isDefault }: ProjectLanguage): ProjectLanguageInput {
  return { locale, displayName, isDefault }
}

/** Adds, removes and promotes project languages, and runs the AI translation, with user feedback. */
export function useProjectLanguageActions(projectId: string, languages: readonly ProjectLanguage[], canEdit: boolean) {
  const { t } = useTranslation()
  const putLanguages = usePutProjectLanguages(projectId)
  const aiTranslate = useAiTranslate(projectId)

  /** Resolves true when the language was added. */
  const addLanguage = async (localeRaw: string, displayNameRaw: string): Promise<boolean> => {
    if (!canEdit) return false
    const locale = normalizeLocale(localeRaw)
    const displayName = displayNameRaw.trim()
    if (!locale || !displayName) {
      toast.error(t('localization.toast.invalidLanguage'))
      return false
    }
    if (languages.some((language) => language.locale.toLowerCase() === locale.toLowerCase())) {
      toast.error(t('localization.toast.languageExists', { name: displayName, locale }))
      return false
    }
    try {
      await putLanguages.mutateAsync([...languages.map(toInput), { locale, displayName, isDefault: false }])
      toast.success(t('localization.toast.languageAdded', { name: displayName }))
      return true
    } catch (error) {
      toast.error(getErrorMessage(error, t('localization.toast.addFailed')))
      return false
    }
  }

  const removeLanguage = async (locale: string, displayName: string) => {
    if (!canEdit) return
    if (languages.find((language) => language.locale === locale)?.isDefault) {
      toast.error(t('localization.toast.cannotRemoveDefault'))
      return
    }
    if (
      !(await confirmDialog({
        message: t('localization.confirm.removeLanguage', { name: displayName }),
        destructive: true,
      }))
    )
      return
    try {
      await putLanguages.mutateAsync(languages.filter((language) => language.locale !== locale).map(toInput))
      toast.success(t('localization.toast.languageRemoved', { name: displayName }))
    } catch (error) {
      if (error instanceof ApiError && error.code === 'LANGUAGE_IN_USE') {
        toast.error(t('localization.toast.languageInUse', { name: displayName, list: languageUsageList(error) }))
        return
      }
      toast.error(getErrorMessage(error, t('localization.toast.removeFailed')))
    }
  }

  const setDefaultLanguage = async (locale: string, displayName: string) => {
    if (!canEdit || putLanguages.isPending) return
    if (!(await confirmDialog(t('localization.confirm.setDefault', { name: displayName })))) return
    try {
      await putLanguages.mutateAsync(
        languages.map((language) => ({ ...toInput(language), isDefault: language.locale === locale })),
      )
      toast.success(t('localization.toast.defaultChanged', { name: displayName }))
    } catch (error) {
      toast.error(getErrorMessage(error, t('localization.toast.defaultFailed')))
    }
  }

  const translateAutomatically = async () => {
    const targetLocales = languages.filter((language) => !language.isDefault).map((language) => language.locale)
    if (!targetLocales.length) {
      toast.info(t('localization.toast.needTargetLanguage'))
      return
    }
    try {
      const result = await aiTranslate.mutateAsync({ targetLocales })
      if (result.failed) toast.warning(t('localization.toast.aiPartial', { failed: result.failed }))
      toast.success(
        result.translated
          ? t('localization.toast.aiTranslated', { count: result.translated })
          : t('localization.toast.aiUpToDate'),
      )
    } catch (error) {
      toast.error(getErrorMessage(error, t('localization.toast.aiFailed')))
    }
  }

  return {
    addLanguage,
    removeLanguage,
    setDefaultLanguage,
    translateAutomatically,
    languagesPending: putLanguages.isPending,
    translating: aiTranslate.isPending,
  }
}
