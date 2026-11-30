import { createContext, useContext, useMemo, type CSSProperties } from 'react'
import type { DesignerWidget, ProjectDesign, ProjectWidgetStyle } from '../types'
import { projectThemeVars } from '../utils/hmi-theme.utils'
import { applyWidgetStyles } from '../utils/widget-style.utils'

/**
 * Widget theme and named styles of the project being shown (designer, preview,
 * runtime). Provided once near the page root; empty outside a project.
 */
export const ProjectDesignContext = createContext<ProjectDesign>({})

const NO_STYLES: ProjectWidgetStyle[] = []

export function useProjectDesign(): ProjectDesign {
  return useContext(ProjectDesignContext)
}

export function useWidgetStyles(): ProjectWidgetStyle[] {
  return useContext(ProjectDesignContext).widgetStyles ?? NO_STYLES
}

/** The widget with its named style under its own config (same object without one). */
export function useStyledWidget<T extends Pick<DesignerWidget, 'type' | 'config'>>(widget: T): T {
  const styles = useWidgetStyles()
  return useMemo(() => applyWidgetStyles(widget, styles), [widget, styles])
}

/** CSS variables of the project widget theme for the screen root carrying `data-hmi-theme={mode}`. */
export function useProjectThemeVars(mode: 'light' | 'dark'): CSSProperties {
  const theme = useContext(ProjectDesignContext).hmiTheme
  return useMemo(() => projectThemeVars(theme, mode), [theme, mode])
}

/** Context value from a project or a release snapshot project (both carry the same fields). */
export function useProjectDesignValue(project: ProjectDesign | null | undefined): ProjectDesign {
  const hmiTheme = project?.hmiTheme
  const widgetStyles = project?.widgetStyles
  return useMemo(() => ({ hmiTheme, widgetStyles }), [hmiTheme, widgetStyles])
}
