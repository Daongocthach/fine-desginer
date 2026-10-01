import { api } from '@/services/api'
import type { User } from '@/types/user.types'
import type { CreateUserPayload, UpdateUserPayload } from '../types'

export function listUsers(signal?: AbortSignal) {
  return api.get<User[]>('/users', { signal })
}

export function createUser(payload: CreateUserPayload) {
  return api.post<User>('/users', payload)
}

export function updateUser(id: string, payload: UpdateUserPayload) {
  return api.patch<User>(`/users/${id}`, payload)
}

export function deleteUser(id: string) {
  return api.delete<User>(`/users/${id}`)
}
