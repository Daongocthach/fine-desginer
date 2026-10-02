import { create } from 'zustand'
import type { RuntimeAuthResponse, RuntimeUser } from '../types/runtime.types'

/**
 * - `idle`: no restore attempted for `projectId`.
 * - `restoring`: the project's refresh cookie is being exchanged.
 */
export type RuntimeSessionStatus = 'idle' | 'restoring' | 'authenticated' | 'unauthenticated'

/**
 * Session of a project's runtime account (separate from the designer session
 * in `useAuthStore`, which a runtime account can never use). One project at a
 * time; the token is kept in memory only and restored from the HttpOnly
 * refresh cookie scoped to `/api/runtime/:projectId/auth`.
 */
export interface RuntimeSessionState {
  projectId: string | null
  accessToken: string | null
  user: RuntimeUser | null
  status: RuntimeSessionStatus
  /** Incremented on every change so responses of an earlier session are discarded. */
  version: number
  /** Switches to `projectId`; returns the version to restore for, or null if already started. */
  beginRestore: (projectId: string) => number | null
  setSession: (projectId: string, session: RuntimeAuthResponse) => void
  clearSession: (projectId: string) => void
  isCurrent: (version: number) => boolean
}

const initialState = { projectId: null, accessToken: null, user: null, status: 'idle', version: 0 } satisfies Pick<
  RuntimeSessionState,
  'projectId' | 'accessToken' | 'user' | 'status' | 'version'
>

export const useRuntimeSessionStore = create<RuntimeSessionState>()((set, get) => ({
  ...initialState,

  beginRestore: (projectId) => {
    const state = get()
    if (state.projectId === projectId && state.status !== 'idle') return null
    const version = state.version + 1
    set({ projectId, accessToken: null, user: null, status: 'restoring', version })
    return version
  },

  setSession: (projectId, { accessToken, user }) =>
    set((state) => ({ projectId, accessToken, user, status: 'authenticated', version: state.version + 1 })),

  clearSession: (projectId) =>
    set((state) => ({
      projectId,
      accessToken: null,
      user: null,
      status: 'unauthenticated',
      version: state.version + 1,
    })),

  isCurrent: (version) => get().version === version,
}))

/** Access token of `projectId`'s runtime session, if any. */
export function runtimeAccessToken(projectId: string): string | null {
  const state = useRuntimeSessionStore.getState()
  return state.projectId === projectId ? state.accessToken : null
}

/** Restores the initial state. Intended for tests. */
export function resetRuntimeSessionStore() {
  useRuntimeSessionStore.setState(initialState)
}
