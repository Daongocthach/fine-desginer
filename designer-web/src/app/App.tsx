import { useSyncExternalStore } from 'react'
import { matchPath, RouterProvider } from 'react-router-dom'
import { Toaster } from '@/common/components/ui/sonner'
import { ROUTE_PATTERNS } from '@/constants/routes'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { AppProviders } from './AppProviders'
import { router } from './router'
import { ConfirmDialogHost } from '@/common/components/feedback'

function useIsDesignerPage() {
  return useSyncExternalStore(
    (callback) => router.subscribe(() => callback()),
    () => Boolean(matchPath({ path: ROUTE_PATTERNS.designer, end: false }, router.state.location.pathname)),
    () => false,
  )
}

function AppContent() {
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const isDesigner = useIsDesignerPage()

  return (
    <>
      <RouterProvider router={router} />
      <ConfirmDialogHost />
      <Toaster richColors closeButton position={isDesigner ? 'bottom-right' : 'top-right'} theme={resolvedTheme} />
    </>
  )
}

export function App() {
  return (
    <AppProviders>
      <AppContent />
    </AppProviders>
  )
}
