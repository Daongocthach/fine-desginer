import { create } from 'zustand'
import type { AuthResponse } from '@/features/auth/types'
import type { User } from '@/types/user.types'

/**
 * - `idle`: the app has not tried to restore the session yet.
 * - `restoring`: the refresh cookie is being exchanged for an access token.
 * - `transitioning`: login, registration or logout is in progress.
 */
export type AuthStatus = 'idle' | 'restoring' | 'transitioning' | 'authenticated' | 'unauthenticated'

export interface AuthState {
  user: User | null
  /** Kept in memory only. Never persist it: the HttpOnly refresh cookie restores the session. */
  accessToken: string | null
  status: AuthStatus
  /** Incremented on every session change so responses of an earlier session can be discarded. */
  sessionVersion: number
  /** Starts restoring the session once per app load. Returns the version to restore for, or null. */
  beginRestore: () => number | null
  /** Ends the current session before login, registration or logout. Returns the transition version. */
  beginTransition: () => number
  setSession: (session: AuthResponse) => void
  setUser: (user: User) => void
  clearSession: () => void
  isCurrentVersion: (version: number) => boolean
}

const initialState = {
  user: null,
  accessToken: null,
  status: 'idle',
  sessionVersion: 0,
} satisfies Pick<AuthState, 'user' | 'accessToken' | 'status' | 'sessionVersion'>

export const useAuthStore = create<AuthState>()((set, get) => ({
  ...initialState,

  beginRestore: () => {
    if (get().status !== 'idle') return null
    set({ status: 'restoring' })
    return get().sessionVersion
  },

  beginTransition: () => {
    const sessionVersion = get().sessionVersion + 1
    set({ sessionVersion, accessToken: null, user: null, status: 'transitioning' })
    return sessionVersion
  },

  setSession: ({ accessToken, user }) =>
    set((state) => ({ sessionVersion: state.sessionVersion + 1, accessToken, user, status: 'authenticated' })),

  setUser: (user) => set({ user }),

  clearSession: () =>
    set((state) => ({
      sessionVersion: state.sessionVersion + 1,
      accessToken: null,
      user: null,
      status: 'unauthenticated',
    })),

  isCurrentVersion: (version) => get().sessionVersion === version,
}))

export const selectCurrentUser = (state: AuthState) => state.user

export const selectIsAuthenticated = (state: AuthState) => Boolean(state.user && state.accessToken)

export const selectIsAuthLoading = (state: AuthState) =>
  state.status === 'idle' || state.status === 'restoring' || state.status === 'transitioning'

/** Restores the initial state. Intended for tests. */
export function resetAuthStore() {
  useAuthStore.setState(initialState)
}
