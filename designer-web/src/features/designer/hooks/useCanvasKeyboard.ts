import { useEffect, useRef, useState } from 'react'

export type CanvasTool = 'pointer' | 'hand'

/**
 * Canvas keys: V / H pick the pointer or hand tool, Space holds the hand tool,
 * Alt shows distance guides and Shift+1 fits the screen to the window.
 */
export function useCanvasKeyboard(onFitToWindow: () => void) {
  const [tool, setTool] = useState<CanvasTool>('pointer')
  const [spacePressed, setSpacePressed] = useState(false)
  const [altPressed, setAltPressed] = useState(false)
  const fitToWindowRef = useRef(onFitToWindow)
  useEffect(() => {
    fitToWindowRef.current = onFitToWindow
  }, [onFitToWindow])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Alt') setAltPressed(true)
      const target = event.target
      const editable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      if (editable || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'Space') {
        event.preventDefault()
        setSpacePressed(true)
      } else if (event.key.toLowerCase() === 'v') {
        setTool('pointer')
      } else if (event.key.toLowerCase() === 'h') {
        setTool('hand')
      } else if (event.shiftKey && (event.key === '!' || event.key === '1' || event.code === 'Digit1')) {
        event.preventDefault()
        fitToWindowRef.current()
      }
    }
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Alt') setAltPressed(false)
      if (event.code === 'Space') setSpacePressed(false)
    }
    const handleBlur = () => {
      setAltPressed(false)
      setSpacePressed(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
    }
  }, [])

  return { tool, setTool, altPressed, handActive: tool === 'hand' || spacePressed }
}
