import { useEffect } from 'react'

export interface KeyboardShortcutHandlers {
  onUndo?: () => void
  onRedo?: () => void
  onSave?: () => void
  onZoomIn?: () => void
  onZoomOut?: () => void
  onZoomReset?: () => void
  onToolSelect?: () => void
  onToolPan?: () => void
  onDuplicate?: () => void
  onCopy?: () => void
  onPaste?: () => void
  onSelectAll?: () => void
  onClearSelection?: () => void
  onNudge?: (dx: number, dy: number) => void
  onToggleLeftSidebar?: () => void
  onToggleRightSidebar?: () => void
  disabled?: boolean
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tagName = target.tagName.toUpperCase()
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT'
}

export function useKeyboardShortcuts(handlers: KeyboardShortcutHandlers) {
  useEffect(() => {
    if (handlers.disabled) return

    const handleKeyDown = (event: KeyboardEvent) => {
      const isEditable = isEditableTarget(event.target)
      const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform)
      const modifier = isMac ? event.metaKey : event.ctrlKey
      const key = event.key.toLowerCase()

      // 1. SAVE: Ctrl+S or Cmd+S
      if (modifier && key === 's' && !event.shiftKey && !event.altKey) {
        event.preventDefault()
        handlers.onSave?.()
        return
      }

      // 2. ZOOM: Ctrl/Cmd + (+ / = / - / _ / 0)
      if (modifier && !event.altKey) {
        if (event.key === '=' || event.key === '+' || event.code === 'Equal' || event.code === 'NumpadAdd') {
          event.preventDefault()
          handlers.onZoomIn?.()
          return
        }
        if (event.key === '-' || event.key === '_' || event.code === 'Minus' || event.code === 'NumpadSubtract') {
          event.preventDefault()
          handlers.onZoomOut?.()
          return
        }
        if (event.key === '0' || event.code === 'Digit0' || event.code === 'Numpad0') {
          event.preventDefault()
          handlers.onZoomReset?.()
          return
        }
      }

      // Editable elements should retain their native undo/redo/arrows/selection
      if (isEditable) return

      // 3. UNDO / REDO:
      if (modifier && key === 'c' && !event.shiftKey && !event.altKey) {
        event.preventDefault()
        handlers.onCopy?.()
        return
      }

      if (modifier && key === 'v' && !event.shiftKey && !event.altKey) {
        event.preventDefault()
        handlers.onPaste?.()
        return
      }

      // Ctrl+Z or Cmd+Z
      if (modifier && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) {
          handlers.onRedo?.()
        } else {
          handlers.onUndo?.()
        }
        return
      }

      // Ctrl+Y (Redo)
      if (modifier && key === 'y' && !event.shiftKey) {
        event.preventDefault()
        handlers.onRedo?.()
        return
      }

      // 4. DUPLICATE: Ctrl+D or Cmd+D
      if (modifier && key === 'd') {
        event.preventDefault()
        handlers.onDuplicate?.()
        return
      }

      // 5. SELECT ALL: Ctrl+A or Cmd+A
      if (modifier && key === 'a') {
        event.preventDefault()
        handlers.onSelectAll?.()
        return
      }

      // 6. TOGGLE SIDEBARS:
      // Ctrl/Cmd + B: left sidebar
      if (modifier && key === 'b' && !event.shiftKey) {
        event.preventDefault()
        handlers.onToggleLeftSidebar?.()
        return
      }

      // Ctrl/Cmd + \ or Ctrl/Cmd + Shift + B: right sidebar
      if (
        (modifier && (event.key === '\\' || event.code === 'Backslash')) ||
        (modifier && event.shiftKey && key === 'b')
      ) {
        event.preventDefault()
        handlers.onToggleRightSidebar?.()
        return
      }

      // 7. TOOL SWITCHING:
      if (!modifier && !event.shiftKey && !event.altKey) {
        if (key === 'v') {
          handlers.onToolSelect?.()
          return
        }
        if (key === 'h') {
          handlers.onToolPan?.()
          return
        }
      }

      // 8. ESCAPE: Clear selection
      if (event.key === 'Escape') {
        handlers.onClearSelection?.()
        return
      }

      // 9. NUDGE: Arrow keys
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault()
        const step = event.shiftKey ? 10 : 1
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
        handlers.onNudge?.(dx, dy)
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handlers])
}
