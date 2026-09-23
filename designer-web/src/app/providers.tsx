import { QueryClientProvider } from '@tanstack/react-query'
import { createContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authStore } from '../features/auth/auth.store'
import type { AuthContextValue, LoginPayload, RegisterPayload } from '../features/auth/auth.types'
import { useAuthMutations, useSessionRefresh } from '../features/auth/use-auth-api'
import type { User } from '../types/user.types'
import { queryClient } from './query-client'
import { ThemeProvider } from './theme-provider'

export const AuthContext = createContext<AuthContextValue | null>(null)

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  )
}

function AuthProvider({ children }: { children: ReactNode }) {
  const [authenticatedUser, setAuthenticatedUser] = useState<User | null>(authStore.user)
  const session = useSessionRefresh(!authStore.token)
  const mutations = useAuthMutations()
  const isLoading = !authStore.token && session.isLoading
  const user = authenticatedUser ?? session.data?.user ?? null

  useEffect(() => {
    const handleExpiredSession = () => {
      setAuthenticatedUser(null)
    }
    window.addEventListener('auth:expired', handleExpiredSession)
    return () => window.removeEventListener('auth:expired', handleExpiredSession)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user && authStore.token),
      isLoading,
      async login(payload: LoginPayload) {
        const nextSession = await mutations.login.mutateAsync(payload)
        authStore.setSession(nextSession)
        setAuthenticatedUser(nextSession.user)
        return nextSession.user
      },
      async register(payload: RegisterPayload) {
        const nextSession = await mutations.register.mutateAsync(payload)
        authStore.setSession(nextSession)
        setAuthenticatedUser(nextSession.user)
        return nextSession.user
      },
      async logout() {
        try {
          await mutations.logout.mutateAsync()
        } finally {
          authStore.clearSession()
          setAuthenticatedUser(null)
        }
      },
      async updateUser(updates: Pick<User, 'displayName'>) {
        const next = await mutations.updateProfile.mutateAsync(updates)
        authStore.setUser(next)
        setAuthenticatedUser(next)
        return next
      },
      changePassword: (currentPassword, newPassword) =>
        mutations.changePassword.mutateAsync({ currentPassword, newPassword }),
    }),
    [isLoading, mutations, user],
  )

  return (
    <ThemeProvider>
      <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    </ThemeProvider>
  )
}
