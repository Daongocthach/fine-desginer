import { RouterProvider } from 'react-router-dom'
import { Toaster } from '@/common/components/ui/sonner'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { AppProviders } from './AppProviders'
import { router } from './router'

function AppContent() {
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  return (
    <>
      <RouterProvider router={router} />
      <Toaster richColors closeButton position="top-right" theme={resolvedTheme} />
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
