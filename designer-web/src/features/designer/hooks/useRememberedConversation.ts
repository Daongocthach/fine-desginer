import { useCallback, useState } from 'react'

/**
 * Conversation picked in each project during this tab session. The designer
 * mounts a new chat panel for every screen; the chat of the project follows
 * the user from screen to screen.
 */
const remembered = new Map<string, string | null>()

/** Undefined until the user picks one (the most recent is shown); null is a new chat. */
export function useRememberedConversation(projectId: string) {
  const [selected, setSelected] = useState<{ projectId: string; id: string | null | undefined }>(() => ({
    projectId,
    id: remembered.get(projectId),
  }))
  const current = selected.projectId === projectId ? selected.id : remembered.get(projectId)
  const select = useCallback(
    (id: string | null) => {
      if (projectId) remembered.set(projectId, id)
      setSelected({ projectId, id })
    },
    [projectId],
  )
  return [current, select] as const
}

/** Forgets the remembered conversations (tests, sign-out). */
export function clearRememberedConversations() {
  remembered.clear()
}
