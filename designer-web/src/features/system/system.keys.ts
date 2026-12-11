export const healthKeys = {
  all: ['system', 'health'] as const,
  backend: () => [...healthKeys.all, 'backend'] as const,
  ai: () => [...healthKeys.all, 'ai'] as const,
}

export const systemUpdateKeys = {
  all: ['system', 'update'] as const,
  status: () => [...systemUpdateKeys.all, 'status'] as const,
}
