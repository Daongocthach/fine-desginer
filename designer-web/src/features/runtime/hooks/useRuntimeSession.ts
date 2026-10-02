import { useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { tagValueKeys } from '@/features/tags/tags.keys'
import { isAbortError, refreshRuntimeSession } from '@/services/api'
import { runtimeKeys } from '../runtime.keys'
import { runtimeLogin, runtimeLogout, runtimeRegister } from '../services/runtime.service'
import { useRuntimeSessionStore } from '../stores/runtime-session.store'
import type { RuntimeLoginPayload, RuntimeRegisterPayload } from '../types/runtime.types'

/**
 * Restores the runtime session of `projectId` from its refresh cookie once,
 * when `enabled` (the project has its own accounts).
 */
export function useRestoreRuntimeSession(projectId: string | undefined, enabled: boolean) {
  useEffect(() => {
    if (!projectId || !enabled) return
    const store = useRuntimeSessionStore.getState()
    const version = store.beginRestore(projectId)
    if (version === null) return
    refreshRuntimeSession(projectId).catch((error: unknown) => {
      if (isAbortError(error)) return
      const current = useRuntimeSessionStore.getState()
      if (current.projectId === projectId && current.status === 'restoring') current.clearSession(projectId)
    })
  }, [enabled, projectId])
}

/**
 * Data read for the previous session must not be shown to the next one. The
 * tag socket re-authenticates by itself when the token changes.
 */
function useResetRuntimeData(projectId: string) {
  const queryClient = useQueryClient()
  return () => {
    queryClient.removeQueries({ queryKey: [...runtimeKeys.project(projectId), 'viewer'] })
    queryClient.removeQueries({ queryKey: tagValueKeys.project(projectId) })
  }
}

export function useRuntimeLogin(projectId: string) {
  const reset = useResetRuntimeData(projectId)
  return useMutation({
    mutationFn: (payload: RuntimeLoginPayload) => runtimeLogin(projectId, payload),
    onSuccess: (session) => {
      reset()
      useRuntimeSessionStore.getState().setSession(projectId, session)
    },
  })
}

export function useRuntimeRegister(projectId: string) {
  return useMutation({ mutationFn: (payload: RuntimeRegisterPayload) => runtimeRegister(projectId, payload) })
}

/** Signs out locally even when the request fails (the cookie then expires on its own). */
export function useRuntimeLogout(projectId: string) {
  const reset = useResetRuntimeData(projectId)
  return useMutation({
    mutationFn: () => runtimeLogout(projectId),
    onSettled: () => {
      reset()
      useRuntimeSessionStore.getState().clearSession(projectId)
    },
  })
}
