export const settingsKeys = {
  all: ['settings'] as const,
  /** Device details that browsers only expose asynchronously (GPU, client hints). */
  deviceDetails: () => [...settingsKeys.all, 'device-details'] as const,
  accessTokens: () => [...settingsKeys.all, 'access-tokens'] as const,
}
