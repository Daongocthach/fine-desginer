import type { AuthResponse } from './auth.types'
import type { User } from '../../types/user.types'

let accessToken: string | null = null

export const authStore = {
  user: null as User | null,
  get token() {
    return accessToken
  },
  setSession({ accessToken: nextAccessToken, user }: AuthResponse) {
    accessToken = nextAccessToken
    this.user = user
  },
  setUser(user: User) {
    this.user = user
  },
  clearSession() {
    accessToken = null
    this.user = null
  },
}
