import { createContext, useContext, useMemo, type CSSProperties } from 'react'
import type { ProjectDesign } from '../types'
import { projectThemeVars } from '../utils/hmi-theme.utils'

/**
 * Widget theme of the project being shown (designer, preview, runtime).
 * Provided once near the page root; empty outside a project.
 */
export const ProjectDesignContext = createContext<ProjectDesign>({})

export function useProjectDesign(): ProjectDesign {
  return useContext(ProjectDesignContext)
}

/** CSS variables of the project widget theme for the screen root carrying `data-hmi-theme={mode}`. */
export function useProjectThemeVars(mode: 'light' | 'dark'): CSSProperties {
  const theme = useContext(ProjectDesignContext).hmiTheme
  return useMemo(() => projectThemeVars(theme, mode), [theme, mode])
}

/** Context value from a project or a release snapshot project (both carry the same fields). */
export function useProjectDesignValue(project: ProjectDesign | null | undefined): ProjectDesign {
  const hmiTheme = project?.hmiTheme
  const runtimeSimulation = project?.runtimeSimulation === true
  return useMemo(() => ({ hmiTheme, runtimeSimulation }), [hmiTheme, runtimeSimulation])
}
