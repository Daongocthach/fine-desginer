import { useMutation, useQuery } from '@tanstack/react-query'
import { authApi } from '@/api/auth.api'
import { authStore } from './auth.store'

export function useSessionRefresh(enabled: boolean) {
  return useQuery({
    queryKey: ['auth', 'session'],
    queryFn: async () => {
      try {
        const session = await authApi.refresh()
        authStore.setSession(session)
        return session
      } catch (error) {
        authStore.clearSession()
        throw error
      }
    },
    enabled,
    retry: false,
    staleTime: Infinity,
  })
}

export function useAuthMutations() {
  const login = useMutation({ mutationFn: authApi.login })
  const register = useMutation({ mutationFn: authApi.register })
  const logout = useMutation({ mutationFn: authApi.logout })
  const updateProfile = useMutation({ mutationFn: authApi.updateProfile })
  const changePassword = useMutation({
    mutationFn: ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) =>
      authApi.changePassword(currentPassword, newPassword),
  })
  return { login, register, logout, updateProfile, changePassword }
}
