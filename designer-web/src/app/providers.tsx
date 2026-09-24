import { QueryClientProvider } from '@tanstack/react-query'
import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authStore } from '../features/auth/auth.store'
import type { AuthContextValue, LoginPayload, RegisterPayload } from '../features/auth/auth.types'
import { useAuthMutations, useSessionRefresh } from '../features/auth/use-auth-api'
import type { User } from '../types/user.types'
import { clearSessionQueryCache, queryClient } from './query-client'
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
  const [isAuthTransitioning, setIsAuthTransitioning] = useState(false)
  const [shouldRestoreSession, setShouldRestoreSession] = useState(!authStore.token)
  const session = useSessionRefresh(shouldRestoreSession && !authStore.token && !isAuthTransitioning)
  const mutations = useAuthMutations()
  const isLoading = isAuthTransitioning || (!authStore.token && session.isLoading)
  const user = authenticatedUser ?? (authStore.token ? (session.data?.user ?? null) : null)

  const clearLocalSession = useCallback(async () => {
    authStore.clearSession()
    setAuthenticatedUser(null)
    await clearSessionQueryCache()
  }, [])

  useEffect(() => {
    const handleExpiredSession = () => {
      setShouldRestoreSession(false)
      void clearLocalSession()
    }
    window.addEventListener('auth:expired', handleExpiredSession)
    return () => window.removeEventListener('auth:expired', handleExpiredSession)
  }, [clearLocalSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user && authStore.token),
      isLoading,
      async login(payload: LoginPayload) {
        setIsAuthTransitioning(true)
        setShouldRestoreSession(false)
        const transitionVersion = authStore.beginSessionTransition()
        setAuthenticatedUser(null)
        try {
          await clearSessionQueryCache()
          const nextSession = await mutations.login.mutateAsync(payload)
          if (!authStore.isCurrentVersion(transitionVersion)) {
            throw new DOMException('Lần đăng nhập đã bị thay thế', 'AbortError')
          }
          authStore.setSession(nextSession)
          setAuthenticatedUser(nextSession.user)
          return nextSession.user
        } finally {
          setIsAuthTransitioning(false)
        }
      },
      async register(payload: RegisterPayload) {
        setIsAuthTransitioning(true)
        setShouldRestoreSession(false)
        const transitionVersion = authStore.beginSessionTransition()
        setAuthenticatedUser(null)
        try {
          await clearSessionQueryCache()
          const nextSession = await mutations.register.mutateAsync(payload)
          if (!authStore.isCurrentVersion(transitionVersion)) {
            throw new DOMException('Lần đăng ký đã bị thay thế', 'AbortError')
          }
          authStore.setSession(nextSession)
          setAuthenticatedUser(nextSession.user)
          return nextSession.user
        } finally {
          setIsAuthTransitioning(false)
        }
      },
      async logout() {
        setIsAuthTransitioning(true)
        setShouldRestoreSession(false)
        authStore.beginSessionTransition()
        setAuthenticatedUser(null)
        try {
          await clearSessionQueryCache()
          await mutations.logout.mutateAsync()
        } finally {
          await clearLocalSession()
          setIsAuthTransitioning(false)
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
    [clearLocalSession, isLoading, mutations, user],
  )

  return (
    <ThemeProvider>
      <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    </ThemeProvider>
  )
}
