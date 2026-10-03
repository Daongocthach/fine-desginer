import { useMemo } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Toaster } from '@/common/components/ui/sonner'
import { ROUTE_PATTERNS } from '@/constants/routes'
import { RuntimeShell } from '@/features/runtime/components/RuntimeShell'
import { AuthProvider } from '@/providers/auth/AuthProvider'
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

/**
 * Standalone Runtime: only the runtime routes, the operator view and the
 * runtime/designer session clients. No designer, editor or admin UI.
 */
export function RuntimeApp({ releaseId }: { releaseId?: string }) {
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const router = useMemo(() => {
    const element = <RuntimeShell pinnedReleaseId={releaseId} designerLogin="document" />
    return createBrowserRouter([
      { path: ROUTE_PATTERNS.runtime, element },
      { path: ROUTE_PATTERNS.runtimeScreen, element },
      { path: '*', element: <RuntimeNotFound /> },
    ])
  }, [releaseId])
  return (
    <QueryProvider>
      <ThemeProvider>
        {/* Restores a designer session (DESIGNER-mode projects) from the refresh cookie. */}
        <AuthProvider>
          <RouterProvider router={router} />
          <Toaster richColors closeButton position="top-right" theme={resolvedTheme} />
        </AuthProvider>
      </ThemeProvider>
    </QueryProvider>
  )
}
