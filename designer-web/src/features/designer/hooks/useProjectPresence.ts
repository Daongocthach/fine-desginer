import { useEffect, useMemo, useState } from 'react'
import { isAbortError } from '@/services/api'
import type { User } from '@/types/user.types'
import { subscribeProjectPresence } from '../services'
import type { ProjectPresenceUser } from '../types'
import { getPresenceId } from '../utils/presence-client.utils'

const RECONNECT_DELAY_MS = 2_000

/**
 * Users who have the project open, including the current tab. The stream
 * reconnects after a drop until the project changes or the component unmounts.
 */
export function useProjectPresence(projectId?: string, currentUser?: User | null) {
  const [remoteUsers, setRemoteUsers] = useState<ProjectPresenceUser[]>([])

  useEffect(() => {
    if (!projectId) return
    const controller = new AbortController()
    let retryTimer: number | undefined
    const connect = async () => {
      try {
        await subscribeProjectPresence(projectId, setRemoteUsers, controller.signal)
      } catch (error: unknown) {
        if (controller.signal.aborted || isAbortError(error)) return
      }
      if (!controller.signal.aborted) retryTimer = window.setTimeout(() => void connect(), RECONNECT_DELAY_MS)
    }
    void connect()
    return () => {
      controller.abort()
      if (retryTimer) window.clearTimeout(retryTimer)
      setRemoteUsers([])
    }
  }, [projectId])

  return useMemo(() => {
    const usersByPresence = new Map(remoteUsers.map((user) => [user.presenceId, user]))
    if (currentUser) {
      const currentPresence: ProjectPresenceUser = {
        presenceId: getPresenceId(currentUser.id),
        id: currentUser.id,
        username: currentUser.username,
        displayName: currentUser.displayName,
        role: currentUser.role,
      }
      usersByPresence.set(currentPresence.presenceId, currentPresence)
    }
    return Array.from(usersByPresence.values())
  }, [currentUser, remoteUsers])
}
