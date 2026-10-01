import { useCallback, useState } from 'react'
import { endSession } from '@/providers/auth/session'
import { logout as logoutRequest } from '../services'

/**
 * Ends the session. The local session and the query cache are cleared even
 * when the logout request fails, so the caller can always leave the page.
 */
export function useLogout() {
  const [isPending, setIsPending] = useState(false)

  const logout = useCallback(async () => {
    setIsPending(true)
    try {
      await endSession(logoutRequest)
    } finally {
      setIsPending(false)
    }
  }, [])

  return { logout, isPending }
}
