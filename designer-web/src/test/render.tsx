import type { ReactElement, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, renderHook, type RenderOptions } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/** Query client without retries or caching delays, so tests observe results immediately. */
export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: 0 },
      mutations: { retry: false },
    },
  })
}

interface ProviderOptions {
  queryClient?: QueryClient
  route?: string
}

function createWrapper({ queryClient = createTestQueryClient(), route = '/' }: ProviderOptions) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
      </QueryClientProvider>
    )
  }
}

export function renderWithProviders(
  ui: ReactElement,
  { queryClient = createTestQueryClient(), route, ...options }: ProviderOptions & Omit<RenderOptions, 'wrapper'> = {},
) {
  return { queryClient, ...render(ui, { wrapper: createWrapper({ queryClient, route }), ...options }) }
}

export function renderHookWithProviders<TResult>(
  hook: () => TResult,
  { queryClient = createTestQueryClient(), route }: ProviderOptions = {},
) {
  return { queryClient, ...renderHook(hook, { wrapper: createWrapper({ queryClient, route }) }) }
}

/** A promise with externally controlled settlement, for ordering asynchronous events in tests. */
export function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
