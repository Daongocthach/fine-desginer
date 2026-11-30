import { useMemo } from 'react'
import type { User } from '@/types/user.types'
import { selectCollaborationPeers, useCollaborationStore } from '../stores/collaboration.store'
import type { ProjectPresenceUser } from '../types'
import { getPresenceId } from '../utils/presence-client.utils'
import { useProjectPresence } from './useProjectPresence'

/**
 * Everyone working on the project, one entry per user: the signed-in user, project presence,
 * and live collaboration peers on this screen (which may know a role presence lacks).
 */
export function useActiveOnlineUsers(projectId: string | undefined, currentUser: User | null | undefined) {
  const onlineUsers = useProjectPresence(projectId, currentUser)
  const collabPeers = useCollaborationStore(selectCollaborationPeers)

  return useMemo(() => {
    const map = new Map<string, ProjectPresenceUser>()
    if (currentUser) {
      map.set(currentUser.id, {
        presenceId: getPresenceId(currentUser.id),
        id: currentUser.id,
        username: currentUser.username,
        displayName: currentUser.displayName,
        role: currentUser.role,
      })
    }
    for (const u of onlineUsers) {
      map.set(u.id, { ...u, role: u.role || (u.id === currentUser?.id ? currentUser?.role : undefined) })
    }
    for (const peer of Object.values(collabPeers)) {
      const existing = map.get(peer.userId)
      if (existing) {
        if (!existing.role && peer.role) existing.role = peer.role
      } else {
        map.set(peer.userId, {
          presenceId: peer.peerId,
          id: peer.userId,
          username: peer.username,
          displayName: peer.displayName,
          role: peer.role,
        })
      }
    }
    return Array.from(map.values())
  }, [currentUser, onlineUsers, collabPeers])
}
