import { RouterProvider } from 'react-router-dom'
import { AppProviders } from './providers'
import { router } from './router'
import { Toaster } from '@/components/ui/sonner'
import { useTheme } from '@/hooks/use-theme'

function AppContent() {
  const { resolvedTheme } = useTheme()
  return (
    <>
      <RouterProvider router={router} />
      <Toaster richColors closeButton position="top-right" theme={resolvedTheme} />
    </>
  )
}

export default function App() {
  return (
    <AppProviders>
      <AppContent />
    </AppProviders>
  )
}
