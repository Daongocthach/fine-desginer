import { RouterProvider } from 'react-router-dom'
import { AppProviders } from './providers'
import { router } from './router'

import { Toaster } from '@/components/ui/sonner'

export default function App() {
  return (
    <AppProviders>
      <RouterProvider router={router} />
      <Toaster richColors position="top-right" theme="dark" />
    </AppProviders>
  )
}
