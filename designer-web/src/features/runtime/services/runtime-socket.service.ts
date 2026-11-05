import { TagValuesSocket, tagValuesSocketUrl } from '@/features/tags/services/tag-values-socket.service'

/**
 * Tag value socket of runtime: values are pushed from the server.
 */
export const runtimeTagValuesSocket = new TagValuesSocket(
  () => tagValuesSocketUrl(),
  (url) => new WebSocket(url),
  {
    getToken: () => null,
    onTokenChange: () => () => {},
    refresh: () => Promise.resolve(),
  },
)
