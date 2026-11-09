import type { ReactNode } from 'react'
import type { RouteObject } from 'react-router-dom'
import { ROUTE_PATTERNS } from '@/constants/routes'

export interface CreateRuntimeRoutesOptions {
  rootMode: boolean
  element: ReactNode
  notFoundElement: ReactNode
}

/**
 * Creates the route definitions for the standalone Runtime SPA.
 * In rootMode, routes are `/` and `/:screenId`.
 * In legacy mode, routes are `/runtime/:projectId` and `/runtime/:projectId/:screenId`.
 */
export function createRuntimeRoutes({
  rootMode,
  element,
  notFoundElement,
}: CreateRuntimeRoutesOptions): RouteObject[] {
  if (rootMode) {
    return [
      { path: ROUTE_PATTERNS.runtimeRoot, element },
      { path: ROUTE_PATTERNS.runtimeRootScreen, element },
      { path: '*', element: notFoundElement },
    ]
  }
  return [
    { path: ROUTE_PATTERNS.runtime, element },
    { path: ROUTE_PATTERNS.runtimeScreen, element },
    { path: '*', element: notFoundElement },
  ]
}
