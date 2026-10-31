import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeAll } from 'vitest'
import i18n from '@/i18n/config'

// jsdom has no ResizeObserver; Radix primitives (Slider, Tooltip…) measure their parts with it.
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

// Tests assert on Vietnamese, the default and source-of-truth language.
beforeAll(async () => {
  await i18n.changeLanguage('vi')
})

afterEach(() => {
  cleanup()
})
