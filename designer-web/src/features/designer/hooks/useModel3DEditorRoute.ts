import { useCallback, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'

/** `?edit3d=<widgetId>`: the MODEL_3D widget open in the full-screen 3D editor. */
export const MODEL_3D_EDITOR_PARAM = 'edit3d'

const OPEN_MODEL_3D_EDITOR_EVENT = 'fine-design:open-model-3d-editor'

/** Asks the designer workspace to open the 3D editor of a widget (canvas and inspector need no router). */
export function openModel3DEditor(widgetId: string) {
  window.dispatchEvent(new CustomEvent<string>(OPEN_MODEL_3D_EDITOR_EVENT, { detail: widgetId }))
}

/**
 * The 3D editor lives in the URL, so a reload keeps it open and the browser's
 * Back button returns to the canvas. Used once, by the designer workspace,
 * which opens it on `openModel3DEditor`.
 */
export function useModel3DEditorRoute() {
  const [searchParams, setSearchParams] = useSearchParams()
  const widgetId = searchParams.get(MODEL_3D_EDITOR_PARAM)

  const open = useCallback(
    (id: string) =>
      setSearchParams((current) => {
        const next = new URLSearchParams(current)
        next.set(MODEL_3D_EDITOR_PARAM, id)
        return next
      }),
    [setSearchParams],
  )

  const close = useCallback(
    () =>
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current)
          next.delete(MODEL_3D_EDITOR_PARAM)
          return next
        },
        { replace: true },
      ),
    [setSearchParams],
  )

  useEffect(() => {
    const handleOpen = (event: Event) => open((event as CustomEvent<string>).detail)
    window.addEventListener(OPEN_MODEL_3D_EDITOR_EVENT, handleOpen)
    return () => window.removeEventListener(OPEN_MODEL_3D_EDITOR_EVENT, handleOpen)
  }, [open])

  return { widgetId, close }
}
