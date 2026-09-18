import { httpClient } from './http-client'
import type { CreateUserPayload, UpdateUserPayload, User } from '../types/user.types'

export const usersApi = {
  findAll: () => httpClient<User[]>('/users'),
  findOne: (id: string) => httpClient<User>(`/users/${id}`),
  create: (payload: CreateUserPayload) => httpClient<User>('/users', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: UpdateUserPayload) =>
    httpClient<User>(`/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  remove: (id: string) => httpClient<User>(`/users/${id}`, { method: 'DELETE' }),
}
