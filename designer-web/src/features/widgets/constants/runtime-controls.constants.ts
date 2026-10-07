/**
 * Touch target of a runtime control (E10): an invisible `::after` centered on
 * the element, at least 44 × 44 px (`size-11`) and never smaller than the
 * element, so a widget drawn smaller than 44 px is still easy to hit without
 * changing its size. Clicks on the pseudo-element reach the element itself.
 * Only for runtime/preview controls; the designer canvas never gets it.
 */
export const RUNTIME_HIT_TARGET_CLASS =
  "relative after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

/** Focus ring of runtime controls (keyboard focus only). */
export const RUNTIME_FOCUS_CLASS =
  'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1'
