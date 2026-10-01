import { useEffect, type PropsWithChildren } from 'react'
import { clearSessionQueryCache } from '@/providers/query/queryClient'
import { setSessionExpiredListener } from '@/services/api'
import { restoreSession } from './session'

/** Restores the session on start and clears the query cache when a refresh ends it. */
export function AuthProvider({ children }: PropsWithChildren) {
  useEffect(() => setSessionExpiredListener(() => void clearSessionQueryCache()), [])

  useEffect(() => {
    void restoreSession()
  }, [])

  return children
}
