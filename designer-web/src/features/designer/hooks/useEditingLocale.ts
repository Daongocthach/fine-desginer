import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { useProjectLanguages, useProjectTranslations } from '@/features/projects/hooks'
import type { ProjectLanguage } from '@/features/projects/types'
import { localizeWidgets, prepareWidgetsForLocaleSave } from '@/features/projects/utils'
import { useScreen } from '@/features/screens/hooks'
import type { Screen } from '@/features/screens/types'
import type { DesignerWidget } from '@/features/widgets/types'
import { useScreenWidgets } from '@/features/widgets/hooks'
import { useStableCallback } from '@/hooks/useStableCallback'
import { getErrorMessage } from '@/services/api'
import { useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import { selectHasUnsavedChanges } from '../stores/designer.selectors'
import { isDesignerDocumentClean } from '../utils/design-sync.utils'
import { toDesignerScreen } from '../utils/design-payload.utils'

const NO_LANGUAGES: ProjectLanguage[] = []

/** The widgets as last loaded or saved for a locale. */
interface LocaleBaseline {
  locale?: string
  widgets: DesignerWidget[]
}

export interface ReloadLatestOptions {
  /** Load even when there are local edits (they are discarded). Used after a save conflict. */
  force?: boolean
  /** Without `force`: load only if the document is still at this revision, i.e. nobody edited meanwhile. */
  ifRevision?: number
  /** Load as one undo step (AI changes stay undoable) instead of starting a new history. */
  keepHistory?: boolean
}

/**
 * The project language whose texts the designer document holds. Switching
 * reloads the screen in that language; saving a non-default language sends
 * only the texts that differ from what was loaded, so they become translations.
 */
export function useEditingLocale(screenId: string, projectId: string | undefined) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const { load, replaceSavedDocument } = useDesignerActions()
  const hasUnsavedChanges = useDesignerStore(selectHasUnsavedChanges)
  const { refetch: refetchScreen } = useScreen(screenId)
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
  const reloadingRef = useRef(false)

  /** Loads the screen in `locale` from `widgets`; `latest` is the stored screen (and design version) they belong to. */
  const loadLocale = useCallback(
    (locale: string | undefined, widgets: DesignerWidget[], latest: Screen) => {
      setSelectedLocale(locale)
      baselineRef.current = { locale, widgets }
      load(toDesignerScreen(latest), widgets)
    },
    [load],
  )

  /**
   * Fetches the stored design with the texts of `locale`. The screen (with its
   * design version) is fetched before the widgets: when someone saves between
   * the two requests, the version is the older one, so the next save gets a
   * conflict instead of overwriting the newer widgets.
   */
  const fetchLatest = useStableCallback(async (locale: string | undefined) => {
    const screenResult = await refetchScreen()
    if (!screenResult.data) throw screenResult.error ?? new Error(t('designer.page.loadError'))
    const [widgetsResult, translationsResult] = await Promise.all([refetchCanonicalWidgets(), refetchTranslations()])
    if (!widgetsResult.data || translationsResult.error)
      throw widgetsResult.error ?? translationsResult.error ?? new Error(t('designer.page.localeLoadError'))
    const widgets =
      locale && defaultLocale
        ? localizeWidgets(widgetsResult.data, translationsResult.data ?? [], locale, defaultLocale)
        : widgetsResult.data
    return { screen: screenResult.data, widgets }
  })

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
    void fetchLatest(defaultLocale).then(
      (latest) => loadLocale(defaultLocale, latest.widgets, latest.screen),
      () => undefined,
    )
  }, [defaultLocale, fetchLatest, loadLocale, selectedRemoved])

  const switchLocale = async (locale: string) => {
    if (!defaultLocale || locale === editingLocale || hasUnsavedChanges) return
    setSwitching(true)
    try {
      const latest = await fetchLatest(locale)
      loadLocale(locale, latest.widgets, latest.screen)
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

  /**
   * Loads the stored design in the language being edited. Resolves true when
   * it was loaded; false when skipped (another reload is running, or without
   * `force` the document was edited meanwhile) or when loading failed.
   */
  const reloadLatest = useStableCallback(async (options: ReloadLatestOptions = {}): Promise<boolean> => {
    if (reloadingRef.current) return false
    reloadingRef.current = true
    setSwitching(true)
    const locale = editingLocale
    try {
      const latest = await fetchLatest(locale)
      const state = store.getState()
      if (!options.force && (state.documentRevision !== options.ifRevision || !isDesignerDocumentClean(state)))
        return false
      if (options.keepHistory) {
        baselineRef.current = { locale, widgets: latest.widgets }
        replaceSavedDocument(toDesignerScreen(latest.screen), latest.widgets, latest.screen.designVersion)
      } else loadLocale(locale, latest.widgets, latest.screen)
      return true
    } catch (error) {
      if (options.force) toast.error(getErrorMessage(error, t('designer.page.loadError')))
      return false
    } finally {
      reloadingRef.current = false
      setSwitching(false)
    }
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
    reloadLatest,
  }
}
