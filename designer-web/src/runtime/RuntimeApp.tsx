import { useMemo } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ConfirmDialogHost } from '@/common/components/feedback/ConfirmDialogHost'
import { Toaster } from '@/common/components/ui/sonner'
import { RuntimeShell } from '@/features/runtime/components/RuntimeShell'
import {
  createRuntimeScreenPath,
  isServerRuntimePath,
  type RuntimeScreenPathBuilder,
} from '@/features/runtime/utils/runtime-navigation.utils'
import { readRuntimeBuildMeta } from '@/features/runtime/utils/runtime-release.utils'
import { createRuntimeRoutes } from '@/features/runtime/utils/runtime-routes.utils'
import { QueryProvider } from '@/providers/query/QueryProvider'
import { selectResolvedTheme, ThemeProvider, useThemeStore } from '@/providers/theme'

function RuntimeNotFound() {
  const { t } = useTranslation()
  return (
    <main role="alert" className="grid h-screen place-items-center bg-background p-6 text-center text-muted-foreground">
      {t('runtime.loadError')}
    </main>
  )
}

export interface RuntimeAppProps {
  releaseId?: string
  projectId?: string
  pathname?: string
  runtimeScreenPath?: RuntimeScreenPathBuilder
}

/**
 * Standalone Runtime: only the runtime routes, the operator view and the
 * runtime session client. No designer, editor or admin UI, and no designer
 * session: the runtime has its own accounts.
 */
export function RuntimeApp({ releaseId, projectId, pathname, runtimeScreenPath }: RuntimeAppProps) {
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const currentPath = pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/')
  const rootMode = !isServerRuntimePath(currentPath)
  const metaProjectId = projectId ?? (typeof document !== 'undefined' ? readRuntimeBuildMeta().projectId : '')

  const router = useMemo(() => {
    const pathBuilder = runtimeScreenPath ?? createRuntimeScreenPath(rootMode)
    const element = (
      <RuntimeShell
        pinnedReleaseId={releaseId}
        rootMode={rootMode}
        defaultProjectId={metaProjectId}
        runtimeScreenPath={pathBuilder}
      />
    )
    const routes = createRuntimeRoutes({
      rootMode,
      element,
      notFoundElement: <RuntimeNotFound />,
    })
    return createBrowserRouter(routes)
  }, [metaProjectId, releaseId, rootMode, runtimeScreenPath])

  return (
    <QueryProvider>
      <ThemeProvider>
        <RouterProvider router={router} />
        <ConfirmDialogHost />
        <Toaster richColors closeButton position="top-right" theme={resolvedTheme} />
      </ThemeProvider>
    </QueryProvider>
  )
}
