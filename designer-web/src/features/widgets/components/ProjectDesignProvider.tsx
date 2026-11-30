import type { ReactNode } from 'react'
import { ProjectDesignContext, useProjectDesignValue } from '../hooks/useProjectDesign'
import type { ProjectDesign } from '../types'

/** Shares the project's widget theme and named styles with every widget below (designer, preview, runtime). */
export function ProjectDesignProvider({
  project,
  children,
}: {
  project: ProjectDesign | null | undefined
  children: ReactNode
}) {
  const value = useProjectDesignValue(project)
  return <ProjectDesignContext.Provider value={value}>{children}</ProjectDesignContext.Provider>
}
