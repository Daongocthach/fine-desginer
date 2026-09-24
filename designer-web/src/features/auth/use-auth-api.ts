import { useMutation, useQuery } from '@tanstack/react-query'
import { authApi } from '@/api/auth.api'
import { authStore } from './auth.store'

export function useSessionRefresh(enabled: boolean) {
  return useQuery({
    queryKey: ['auth', 'session'],
    queryFn: async () => {
      try {
        // Session restoration rotates the refresh token on the server. It must
        // survive React StrictMode's development-only mount/unmount cycle;
        // aborting the first observer can otherwise invalidate the rotation.
        const session = await authApi.refresh()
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
