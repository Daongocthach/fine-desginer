import type { AuthResponse } from './auth.types'
import type { User } from '../../types/user.types'

let accessToken: string | null = null
let sessionVersion = 0

export const authStore = {
  user: null as User | null,
  get token() {
    return accessToken
  },
  get version() {
    return sessionVersion
  },
  beginSessionTransition() {
    sessionVersion += 1
    accessToken = null
    this.user = null
    return sessionVersion
  },
  isCurrentVersion(version: number) {
    return sessionVersion === version
  },
  setSession({ accessToken: nextAccessToken, user }: AuthResponse) {
    sessionVersion += 1
    accessToken = nextAccessToken
    this.user = user
  },
  setUser(user: User) {
    this.user = user
  },
  clearSession() {
    sessionVersion += 1
    accessToken = null
    this.user = null
  },
}
