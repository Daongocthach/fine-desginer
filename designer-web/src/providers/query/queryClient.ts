import { QueryClient } from '@tanstack/react-query'

export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  })
}

export const queryClient = createAppQueryClient()

/** Cancels in-flight queries and drops every cached query and mutation of the current session. */
export async function clearSessionQueryCache(client: QueryClient = queryClient) {
  await client.cancelQueries()
  client.clear()
}
