import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { useProjectLanguages, useProjectTranslations } from '@/features/projects/hooks'
import type { ProjectLanguage } from '@/features/projects/types'
import { localizeWidgets, prepareWidgetsForLocaleSave } from '@/features/projects/utils'
import type { DesignerWidget } from '@/features/widgets/types'
import { useScreenWidgets } from '@/features/widgets/hooks'
import { useStableCallback } from '@/hooks/useStableCallback'
import { getErrorMessage } from '@/services/api'
import { useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import { selectHasUnsavedChanges } from '../stores/designer.selectors'

const NO_LANGUAGES: ProjectLanguage[] = []

/** The widgets as last loaded or saved for a locale. */
interface LocaleBaseline {
  locale?: string
  widgets: DesignerWidget[]
}

/**
 * The project language whose texts the designer document holds. Switching
 * reloads the screen in that language; saving a non-default language sends
 * only the texts that differ from what was loaded, so they become translations.
 */
export function useEditingLocale(screenId: string, projectId: string | undefined) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const { load } = useDesignerActions()
  const hasUnsavedChanges = useDesignerStore(selectHasUnsavedChanges)
  const { refetch: refetchCanonicalWidgets } = useScreenWidgets(screenId)
  const { refetch: refetchTranslations } = useProjectTranslations(projectId)
  const languages = useProjectLanguages(projectId).data ?? NO_LANGUAGES
  const defaultLocale = languages.find((language) => language.isDefault)?.locale
  const [selectedLocale, setSelectedLocale] = useState<string>()
  const editingLocale = languages.some((language) => language.locale === selectedLocale)
    ? selectedLocale
    : defaultLocale
  const [switching, setSwitching] = useState(false)
  const baselineRef = useRef<LocaleBaseline>({ locale: editingLocale, widgets: store.getState().widgets })

  /** Reloads the screen in `locale` from `widgets`, keeping the server version of the design. */
  const loadLocale = useCallback(
    (locale: string, widgets: DesignerWidget[]) => {
      setSelectedLocale(locale)
      baselineRef.current = { locale, widgets }
      const { screen, serverVersion } = store.getState()
      load(screen ? { ...screen, designVersion: serverVersion } : null, widgets)
    },
    [load, store],
  )

  // Reload the stored (default language) texts when the default language
  // changes, set in the translation table or by someone else, or when the
  // language being edited is removed from the project.
  const previousDefaultRef = useRef<string | undefined>(undefined)
  const selectedRemoved = Boolean(selectedLocale) && !languages.some((language) => language.locale === selectedLocale)
  useEffect(() => {
    const previous = previousDefaultRef.current
    previousDefaultRef.current = defaultLocale
    const defaultChanged = Boolean(previous) && previous !== defaultLocale
    if (!defaultLocale || (!defaultChanged && !selectedRemoved)) return
    void refetchCanonicalWidgets().then((result) => {
      if (result.data) loadLocale(defaultLocale, result.data)
    })
  }, [defaultLocale, loadLocale, refetchCanonicalWidgets, selectedRemoved])

  const switchLocale = async (locale: string) => {
    if (!defaultLocale || locale === editingLocale || hasUnsavedChanges) return
    setSwitching(true)
    try {
      const [widgetsResult, translationsResult] = await Promise.all([refetchCanonicalWidgets(), refetchTranslations()])
      if (!widgetsResult.data || translationsResult.error)
        throw translationsResult.error ?? new Error(t('designer.page.localeLoadError'))
      loadLocale(locale, localizeWidgets(widgetsResult.data, translationsResult.data ?? [], locale, defaultLocale))
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.page.localeSwitchError')))
    } finally {
      setSwitching(false)
    }
  }

  /** Stable, so memoized widgets that offer a language switch do not re-render. */
  const changeLocale = useStableCallback((locale: string) => {
    void switchLocale(locale)
  })

  /** The widgets to send when saving `widgets` as the texts of `locale`. */
  const widgetsForSave = useCallback(
    (widgets: DesignerWidget[], locale: string | undefined) => {
      const baseline = baselineRef.current.locale === locale ? baselineRef.current.widgets : []
      return prepareWidgetsForLocaleSave(widgets, baseline, locale, defaultLocale)
    },
    [defaultLocale],
  )

  /** Records what the server now stores for `locale`. */
  const rememberSaved = useCallback((locale: string | undefined, widgets: DesignerWidget[]) => {
    baselineRef.current = { locale, widgets }
  }, [])

  /** After the server replaced the document (AI proposal), editing continues in the default language. */
  const resetToDefault = useCallback(
    (widgets: DesignerWidget[]) => {
      setSelectedLocale(defaultLocale)
      baselineRef.current = { locale: defaultLocale, widgets }
    },
    [defaultLocale],
  )

  return {
    languages,
    defaultLocale,
    editingLocale,
    /** True while switching, or while there are unsaved changes (switching would drop them). */
    switchDisabled: switching || hasUnsavedChanges,
    changeLocale,
    widgetsForSave,
    rememberSaved,
    resetToDefault,
  }
}
