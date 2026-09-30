import { useEffect, useMemo, useState } from 'react'
import { projectPresenceApi, type ProjectPresenceUser } from '@/api/project-presence.api'
import { getPresenceId } from '@/features/designer/presence-client'
import type { User } from '@/types/user.types'

export function useProjectPresence(projectId?: string, currentUser?: User | null) {
  const [remoteUsers, setRemoteUsers] = useState<ProjectPresenceUser[]>([])

  useEffect(() => {
    if (!projectId) return
    const controller = new AbortController()
    let retryTimer: number | undefined

    const connect = async () => {
      try {
        await projectPresenceApi.subscribe(projectId, setRemoteUsers, controller.signal)
      } catch (error: unknown) {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return
      }
      if (!controller.signal.aborted) retryTimer = window.setTimeout(connect, 2_000)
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
      }
      usersByPresence.set(currentPresence.presenceId, currentPresence)
    }
    return Array.from(usersByPresence.values())
  }, [currentUser, remoteUsers])
}
