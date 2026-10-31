import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      // UI-heavy tests (icon picker, inspector) need more than the 5 s default
      // when other suites share the CPU, e.g. web and server tests run together.
      testTimeout: 15_000,
      restoreMocks: true,
      clearMocks: true,
    },
  }),
)
