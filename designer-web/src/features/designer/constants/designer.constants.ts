/** Undo and redo keep at most this many document snapshots each. */
export const HISTORY_LIMIT = 100

export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 4
/** Zoom change of one zoom-in / zoom-out step. */
export const ZOOM_STEP = 0.25

export const DEFAULT_GRID_SIZE = 10

/** Smallest screen size accepted by the screen property panel. */
export const MIN_SCREEN_WIDTH = 320
export const MIN_SCREEN_HEIGHT = 240

/** Pause after the last edit before the design is saved. */
export const AUTOSAVE_DELAY_MS = 800
/** Longest time leaving the editor waits for pending edits to be saved before asking. */
export const LEAVE_SAVE_WAIT_MS = 4_000
/** Pause before retrying a failed save. */
export const AUTOSAVE_RETRY_DELAY_MS = 5_000
/** How often an open editor checks whether the screen design was saved elsewhere. */
export const REMOTE_DESIGN_POLL_MS = 10_000
/** Longest time a save waits for a pointer gesture (drag, resize, pinch) to finish. */
export const MAX_GESTURE_SAVE_DEFERRAL_MS = 5_000
/** How often a deferred save checks whether the gesture has ended. */
export const GESTURE_SAVE_POLL_MS = 250

/** Initial canvas grid line color. */
export const DEFAULT_GRID_COLOR = '#94a3b8'

/** Scroll area of a right-sidebar tab: the only scroller below the fixed tab bar and header. */
export const INSPECTOR_SCROLL_CLASS_NAME =
  'min-h-0 flex-1 overflow-y-auto pb-8 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]'

/**
 * Stacking inside the canvas surface (its `transform` keeps these from reaching the page).
 * Widgets use their own zIndex and an open popup lifts its content above 10000, so editor
 * overlays sit past any popup level: the marquee, then smart guides on top.
 */
export const CANVAS_MARQUEE_Z_INDEX = 50_000
export const CANVAS_SMART_GUIDES_Z_INDEX = 50_001
