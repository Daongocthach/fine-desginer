import type { PropsWithChildren } from 'react'
import { AuthProvider } from '@/providers/auth/AuthProvider'
import { QueryProvider } from '@/providers/query'
import { ThemeProvider } from '@/providers/theme'

/** Application-wide providers. Client state lives in Zustand stores, so only effects need a provider. */
export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryProvider>
      <ThemeProvider>
        <AuthProvider>{children}</AuthProvider>
      </ThemeProvider>
    </QueryProvider>
  )
}
