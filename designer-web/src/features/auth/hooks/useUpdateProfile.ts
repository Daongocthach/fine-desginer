import { useMutation } from '@tanstack/react-query'
import { useAuthStore } from '@/providers/auth/authStore'
import { updateProfile } from '../services'
import type { UpdateProfilePayload } from '../types'

export function useUpdateProfile() {
  const setUser = useAuthStore((state) => state.setUser)
  return useMutation({
    mutationFn: (payload: UpdateProfilePayload) => updateProfile(payload),
    onSuccess: (user) => setUser(user),
  })
}
