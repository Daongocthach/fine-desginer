import { createContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authApi } from '../api/auth.api'
import { authStore } from '../features/auth/auth.store'
import type { AuthContextValue, LoginPayload, RegisterPayload } from '../features/auth/auth.types'
import type { User } from '../types/user.types'
import { ThemeProvider } from './theme-provider'

export const AuthContext = createContext<AuthContextValue | null>(null)

export function AppProviders({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(authStore.user)
  const [isLoading, setIsLoading] = useState(!authStore.token)

  useEffect(() => {
    let isMounted = true

    if (!authStore.token) {
      authApi
        .refresh()
        .then((session) => {
          if (!isMounted) return
          authStore.setSession(session)
          setUser(session.user)
        })
        .catch(() => {
          if (!isMounted) return
          authStore.clearSession()
          setUser(null)
        })
        .finally(() => {
          if (isMounted) setIsLoading(false)
        })
    }

    const handleExpiredSession = () => {
      if (isMounted) setUser(null)
    }
    window.addEventListener('auth:expired', handleExpiredSession)
    return () => {
      isMounted = false
      window.removeEventListener('auth:expired', handleExpiredSession)
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user && authStore.token),
      isLoading,
      async login(payload: LoginPayload) {
        const session = await authApi.login(payload)
        authStore.setSession(session)
        setUser(session.user)
        return session.user
      },
      async register(payload: RegisterPayload) {
        const session = await authApi.register(payload)
        authStore.setSession(session)
        setUser(session.user)
        return session.user
      },
      async logout() {
        try {
          await authApi.logout()
        } finally {
          authStore.clearSession()
          setUser(null)
        }
      },
      async updateUser(updates: Pick<User, 'displayName' | 'email'>) {
        const next = await authApi.updateProfile(updates)
        authStore.setUser(next)
        setUser(next)
        return next
      },
      changePassword: authApi.changePassword,
    }),
    [isLoading, user],
  )

  return (
    <ThemeProvider>
      <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    </ThemeProvider>
  )
}
