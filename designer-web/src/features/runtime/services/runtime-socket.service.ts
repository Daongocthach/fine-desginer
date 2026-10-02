import { TagValuesSocket, tagValuesSocketUrl } from '@/features/tags/services/tag-values-socket.service'
import { refreshRuntimeSession } from '@/services/api'
import { useRuntimeSessionStore } from '../stores/runtime-session.store'

/**
 * Tag value socket of runtime accounts: authenticates with the runtime
 * session of the open project (the server then only pushes the tags of the
 * widgets the account's role sees). Without a session (anonymous PUBLIC
 * viewers) it stays unavailable and values are polled.
 */
export const runtimeTagValuesSocket = new TagValuesSocket(
  () => tagValuesSocketUrl(),
  (url) => new WebSocket(url),
  {
    getToken: () => useRuntimeSessionStore.getState().accessToken,
    onTokenChange: (listener) => useRuntimeSessionStore.subscribe((state) => listener(state.accessToken)),
    refresh: () => {
      const projectId = useRuntimeSessionStore.getState().projectId
      return projectId ? refreshRuntimeSession(projectId) : Promise.reject(new Error('No runtime session'))
    },
  },
)
