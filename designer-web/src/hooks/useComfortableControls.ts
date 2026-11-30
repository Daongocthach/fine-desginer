import { useEffect } from 'react'

const CLASS_NAME = 'ui-comfortable'
let users = 0

/**
 * Raises default buttons, inputs and selects to 40px (Stitch design system) while the calling layout is mounted.
 * The class goes on <html> so dialogs and popovers portaled to <body> follow the page. The designer never calls
 * this, so its dense panels keep 36px controls.
 */
export function useComfortableControls() {
  useEffect(() => {
    users += 1
    document.documentElement.classList.add(CLASS_NAME)
    return () => {
      users -= 1
      if (users === 0) document.documentElement.classList.remove(CLASS_NAME)
    }
  }, [])
}
