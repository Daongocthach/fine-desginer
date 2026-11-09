import { describe, expect, it } from 'vitest'
import { ROUTE_PATTERNS } from '@/constants/routes'
import { createRuntimeRoutes } from '@/features/runtime/utils/runtime-routes.utils'

describe('RuntimeApp route selection', () => {
  it('registers root routes / and /:screenId in rootMode', () => {
    const routes = createRuntimeRoutes({
      rootMode: true,
      element: <div data-testid="runtime-shell" />,
      notFoundElement: <div data-testid="not-found" />,
    })

    const paths = routes.map((r) => r.path)
    expect(paths).toEqual([ROUTE_PATTERNS.runtimeRoot, ROUTE_PATTERNS.runtimeRootScreen, '*'])
    expect(paths).toContain('/')
    expect(paths).toContain('/:screenId')
  })

  it('registers legacy /runtime routes in non-root mode', () => {
    const routes = createRuntimeRoutes({
      rootMode: false,
      element: <div data-testid="runtime-shell" />,
      notFoundElement: <div data-testid="not-found" />,
    })

    const paths = routes.map((r) => r.path)
    expect(paths).toEqual([ROUTE_PATTERNS.runtime, ROUTE_PATTERNS.runtimeScreen, '*'])
    expect(paths).toContain('/runtime/:projectId')
    expect(paths).toContain('/runtime/:projectId/:screenId')
  })
})
