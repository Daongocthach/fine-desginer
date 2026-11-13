import { useEffect, useLayoutEffect, useRef } from 'react'
import type { AlignMode, LayerOrder } from '../utils/widget-arrange.utils'

export interface KeyboardShortcutHandlers {
  onUndo?: () => void
  onRedo?: () => void
  onSave?: () => void
  onZoomIn?: () => void
  onZoomOut?: () => void
  onZoomReset?: () => void
  onAdjustFontSize?: (delta: number) => void
  onDuplicate?: () => void
  onCopy?: () => void
  onPaste?: (event?: ClipboardEvent) => void
  onSelectAll?: () => void
  onClearSelection?: () => void
  onNudge?: (dx: number, dy: number) => void
  onToggleLeftSidebar?: () => void
  onToggleRightSidebar?: () => void
  onCut?: () => void
  onDelete?: () => void
  onGroup?: () => void
  onUngroup?: () => void
  onArrange?: (order: LayerOrder) => void
  onAlign?: (mode: AlignMode) => void
  onToggleLock?: () => void
  onToggleVisible?: () => void
  onShowShortcuts?: () => void
}

/** Alt + key aligns the selection (like Figma); `event.code` because Alt changes `event.key` on macOS. */
const ALIGN_KEYS: Record<string, AlignMode> = {
  KeyA: 'left',
  KeyH: 'hcenter',
  KeyD: 'right',
  KeyW: 'top',
  KeyV: 'vcenter',
  KeyS: 'bottom',
}

/** Arrow keys move by this many pixels; with Shift by the large step, with Alt by the fine (0.1 px) step. */
const NUDGE_STEP = 1
const NUDGE_LARGE_STEP = 10
const NUDGE_FINE_STEP = 0.1

let lastPasteEventTime = 0

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target.closest?.('[contenteditable="true"]')) return true
  const tagName = target.tagName.toUpperCase()
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT'
}

function hasTextSelection(): boolean {
  const selection = window.getSelection?.()
  return Boolean(selection && !selection.isCollapsed && selection.toString().trim())
}

function handleShortcut(event: KeyboardEvent, handlers: KeyboardShortcutHandlers) {
  const modifier = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()
  const run = (handler?: () => void) => {
    event.preventDefault()
    handler?.()
  }

  // Save and zoom also work while typing in a field, except inline text editing where +/- resizes font.
  if (modifier && key === 's' && !event.shiftKey && !event.altKey) return run(handlers.onSave)
  const isInlineInput = event.target instanceof HTMLElement && event.target.dataset.inlineTextEdit === 'true'
  if (modifier && !event.altKey && !isInlineInput) {
    if (event.key === '=' || event.key === '+' || event.code === 'Equal' || event.code === 'NumpadAdd')
      return run(handlers.onZoomIn)
    if (event.key === '-' || event.key === '_' || event.code === 'Minus' || event.code === 'NumpadSubtract')
      return run(handlers.onZoomOut)
    if (event.key === '0' || event.code === 'Digit0' || event.code === 'Numpad0') return run(handlers.onZoomReset)
  }

  // Editable elements keep their native undo/redo, clipboard, arrows and selection.
  if (isEditableTarget(event.target)) return

  // Font size adjustment for selected widgets: Ctrl + Shift + > / <
  if (modifier && event.shiftKey && (event.key === '>' || event.key === '.')) {
    return run(() => handlers.onAdjustFontSize?.(2))
  }
  if (modifier && event.shiftKey && (event.key === '<' || event.key === ',')) {
    return run(() => handlers.onAdjustFontSize?.(-2))
  }

  // Selected page text (e.g. an assistant reply) is copied by the browser, not as widgets.
  if (modifier && key === 'c' && !event.shiftKey && !event.altKey) {
    if (hasTextSelection()) return
    return run(handlers.onCopy)
  }
  if (modifier && key === 'x' && !event.shiftKey && !event.altKey) return run(handlers.onCut)
  if (modifier && key === 'g') return run(event.shiftKey ? handlers.onUngroup : handlers.onGroup)
  if (modifier && key === 'l' && event.shiftKey) return run(handlers.onToggleLock)
  if (modifier && key === 'h' && event.shiftKey) return run(handlers.onToggleVisible)
  if (modifier && (event.code === 'BracketRight' || event.code === 'BracketLeft')) {
    const forward = event.code === 'BracketRight'
    const order: LayerOrder =
      event.shiftKey || event.altKey ? (forward ? 'front' : 'back') : forward ? 'forward' : 'backward'
    return run(() => handlers.onArrange?.(order))
  }
  if (event.altKey && !modifier && !event.shiftKey && ALIGN_KEYS[event.code]) {
    const mode = ALIGN_KEYS[event.code]
    return run(() => handlers.onAlign?.(mode))
  }
  if (!modifier && !event.altKey && (event.key === '?' || (event.shiftKey && event.code === 'Slash')))
    return run(handlers.onShowShortcuts)
  if (!modifier && (event.key === 'Delete' || event.key === 'Backspace')) return run(handlers.onDelete)
  if (modifier && key === 'v' && !event.shiftKey && !event.altKey) {
    // Allow the native 'paste' event to fire so event.clipboardData is accessible.
    // If the browser does not dispatch 'paste' for non-editable targets (e.g. Safari on macOS),
    // fallback to triggering onPaste directly after a short tick.
    const triggerTime = Date.now()
    setTimeout(() => {
      if (lastPasteEventTime < triggerTime) {
        handlers.onPaste?.()
      }
    }, 30)
    return
  }
  if (modifier && key === 'z') return run(event.shiftKey ? handlers.onRedo : handlers.onUndo)
  if (modifier && key === 'y' && !event.shiftKey) return run(handlers.onRedo)
  if (modifier && key === 'd') return run(handlers.onDuplicate)
  if (modifier && key === 'a') return run(handlers.onSelectAll)
  if (modifier && key === 'b' && !event.shiftKey) return run(handlers.onToggleLeftSidebar)
  if ((modifier && (event.key === '\\' || event.code === 'Backslash')) || (modifier && event.shiftKey && key === 'b'))
    return run(handlers.onToggleRightSidebar)
  if (event.key === 'Escape') {
    // Escape closes an open dialog or menu first; the selection behind it stays.
    if (document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"]')) return
    handlers.onClearSelection?.()
    return
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault()
    const step = event.shiftKey ? NUDGE_LARGE_STEP : event.altKey ? NUDGE_FINE_STEP : NUDGE_STEP
    const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
    const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
    handlers.onNudge?.(dx, dy)
  }
}

/**
 * Designer keyboard shortcuts (Ctrl/Cmd on macOS). The listener is attached
 * once and always calls the latest handlers.
 */
export function useKeyboardShortcuts(handlers: KeyboardShortcutHandlers) {
  const handlersRef = useRef(handlers)
  useLayoutEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => handleShortcut(event, handlersRef.current)
    const handlePaste = (event: ClipboardEvent) => {
      lastPasteEventTime = Date.now()
      if (isEditableTarget(event.target)) return
      handlersRef.current.onPaste?.(event)
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    window.addEventListener('paste', handlePaste, { capture: true })
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true })
      window.removeEventListener('paste', handlePaste, { capture: true })
    }
  }, [])
}
