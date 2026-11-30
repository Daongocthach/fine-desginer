import { useCallback, useEffect, useState } from 'react'
import { FOCUS_CHART_SERIES_EVENT } from '@/features/widgets/utils/chart-series.utils'
import { useMediaQuery } from '@/hooks'
import type { DesignerMobileTab } from '../components/DesignerMobileTabBar'
import type { ProjectSidebarTab } from '../components/DesignerProjectSidebar'
import { FOCUS_TEXT_TEMPLATE_EVENT } from '../constants/text-template.constants'
import { SIDEBAR_WIDTH_LIMITS, isWideSidebarTab, useDesignerPreferences } from '../stores/designer-preferences.store'
import type { RightSidebarTab } from '../types'

/**
 * Below Tailwind's `md` (matches the `max-md:` classes on the sidebars): the
 * sidebars open as a bottom sheet, picked from a tab bar under the canvas.
 */
const PHONE_LAYOUT_QUERY = '(max-width: 767px)'

/** Project sidebar tabs reached from the phone "Insert" tab. */
const INSERT_SIDEBAR_TABS: readonly ProjectSidebarTab[] = ['widgets', 'components']

type OpenValue = boolean | ((open: boolean) => boolean)

/**
 * Layout state of the editor's two sidebars: open/closed and width (persisted preferences),
 * the project sidebar tab, the inspector tab, and the phone bottom sheet and tab bar.
 */
export function useWorkspaceSidebars() {
  const leftSidebarOpen = useDesignerPreferences((prefs) => prefs.leftSidebarOpen)
  const rightSidebarOpen = useDesignerPreferences((prefs) => prefs.rightSidebarOpen)
  // Data-heavy tabs (tags, database, code…) remember their own, wider panel width.
  const leftWidthKey = useDesignerPreferences((prefs) =>
    isWideSidebarTab(prefs.leftSidebarTab) ? 'leftWidePanelWidth' : 'leftPanelWidth',
  )
  const leftWidthLimits = SIDEBAR_WIDTH_LIMITS[leftWidthKey === 'leftWidePanelWidth' ? 'leftWide' : 'left']
  const leftPanelWidth = useDesignerPreferences((prefs) => prefs[leftWidthKey])
  const rightSidebarWidth = useDesignerPreferences((prefs) => prefs.rightSidebarWidth)
  const sidebarMode = useDesignerPreferences((prefs) => prefs.leftSidebarTab)
  const setPreference = useDesignerPreferences((prefs) => prefs.setPreference)
  // Phone widths: the sidebars share one bottom sheet, so only one is open at a time.
  const phoneLayout = useMediaQuery(PHONE_LAYOUT_QUERY)
  const [rightSidebarTab, setRightSidebarTab] = useState<RightSidebarTab>('design')
  const [sheetExpanded, setSheetExpanded] = useState(false)

  const setLeftSidebarOpen = useCallback(
    (value: OpenValue) => {
      const open = typeof value === 'function' ? value(useDesignerPreferences.getState().leftSidebarOpen) : value
      setPreference('leftSidebarOpen', open)
      if (open && phoneLayout) setPreference('rightSidebarOpen', false)
    },
    [phoneLayout, setPreference],
  )
  const setRightSidebarOpen = useCallback(
    (value: OpenValue) => {
      const open = typeof value === 'function' ? value(useDesignerPreferences.getState().rightSidebarOpen) : value
      setPreference('rightSidebarOpen', open)
      if (open && phoneLayout) setPreference('leftSidebarOpen', false)
    },
    [phoneLayout, setPreference],
  )
  const setSidebarMode = useCallback((tab: ProjectSidebarTab) => setPreference('leftSidebarTab', tab), [setPreference])

  useEffect(() => {
    if (phoneLayout && useDesignerPreferences.getState().leftSidebarOpen) setPreference('rightSidebarOpen', false)
  }, [phoneLayout, setPreference])

  // Editing a text template or chart series from the canvas opens the inspector.
  useEffect(() => {
    const openInspector = () => setRightSidebarOpen(true)
    window.addEventListener(FOCUS_TEXT_TEMPLATE_EVENT, openInspector)
    window.addEventListener(FOCUS_CHART_SERIES_EVENT, openInspector)
    return () => {
      window.removeEventListener(FOCUS_TEXT_TEMPLATE_EVENT, openInspector)
      window.removeEventListener(FOCUS_CHART_SERIES_EVENT, openInspector)
    }
  }, [setRightSidebarOpen])

  const showSidebarTab = useCallback(
    (tab: ProjectSidebarTab) => {
      setSidebarMode(tab)
      setLeftSidebarOpen(true)
    },
    [setLeftSidebarOpen, setSidebarMode],
  )

  const isNavItemActive = (id: ProjectSidebarTab) =>
    sidebarMode === id || (id === 'widgets' && sidebarMode === 'components')

  /** Activity bar: opens the sidebar on a tab; selecting the open tab closes it again. */
  const selectProjectNav = (id: ProjectSidebarTab) => {
    const active = isNavItemActive(id)
    if (leftSidebarOpen && active) {
      setLeftSidebarOpen(false)
      return
    }
    if (!active) setSidebarMode(id)
    setLeftSidebarOpen(true)
  }

  const activeMobileTab: DesignerMobileTab | null = leftSidebarOpen
    ? sidebarMode === 'screens'
      ? 'screens'
      : INSERT_SIDEBAR_TABS.includes(sidebarMode)
        ? 'insert'
        : 'more'
    : rightSidebarOpen
      ? rightSidebarTab === 'layers'
        ? 'layers'
        : 'properties'
      : null

  const selectMobileTab = (tab: Exclude<DesignerMobileTab, 'more'>) => {
    if (tab === activeMobileTab) {
      if (tab === 'properties' || tab === 'layers') setRightSidebarOpen(false)
      else setLeftSidebarOpen(false)
      return
    }
    if (tab === 'screens' || tab === 'insert') {
      if (tab === 'screens') setSidebarMode('screens')
      else if (!INSERT_SIDEBAR_TABS.includes(sidebarMode)) setSidebarMode('widgets')
      setLeftSidebarOpen(true)
      return
    }
    if (tab === 'layers') setRightSidebarTab('layers')
    else if (rightSidebarTab === 'layers') setRightSidebarTab('design')
    setRightSidebarOpen(true)
  }

  return {
    phoneLayout,
    leftSidebarOpen,
    rightSidebarOpen,
    setLeftSidebarOpen,
    setRightSidebarOpen,
    leftPanelWidth,
    leftWidthLimits,
    setLeftPanelWidth: (width: number) => setPreference(leftWidthKey, width),
    rightSidebarWidth,
    setRightSidebarWidth: (width: number) => setPreference('rightSidebarWidth', width),
    sidebarMode,
    showSidebarTab,
    isNavItemActive: (id: ProjectSidebarTab) => leftSidebarOpen && isNavItemActive(id),
    selectProjectNav,
    rightSidebarTab,
    setRightSidebarTab,
    sheetExpanded,
    setSheetExpanded,
    activeMobileTab,
    selectMobileTab,
  }
}
