export const healthKeys = {
  all: ['system', 'health'] as const,
  backend: () => [...healthKeys.all, 'backend'] as const,
  ai: () => [...healthKeys.all, 'ai'] as const,
  redis: () => [...healthKeys.all, 'redis'] as const,
}
