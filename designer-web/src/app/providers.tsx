import { createContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authApi } from '../api/auth.api'
import { authStore } from '../features/auth/auth.store'
import type { AuthContextValue, LoginPayload, RegisterPayload } from '../features/auth/auth.types'
import type { User } from '../types/user.types'

export const AuthContext = createContext<AuthContextValue | null>(null)

export function AppProviders({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(authStore.user)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    authApi
      .refresh()
      .then((session) => {
        authStore.setSession(session)
        setUser(session.user)
      })
      .catch(() => {
        authStore.clearSession()
        setUser(null)
      })
      .finally(() => setIsLoading(false))

    const handleExpiredSession = () => setUser(null)
    window.addEventListener('auth:expired', handleExpiredSession)
    return () => window.removeEventListener('auth:expired', handleExpiredSession)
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

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
