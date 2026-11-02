import { create } from 'zustand'

/** Upload of the model of one MODEL_3D widget, kept while its inspector is closed. */
export interface WidgetModelUpload {
  /** Share sent (0–1) of a chunked upload; `undefined` for a single request. */
  cancel?: () => void
  progress?: number
  /** CAD file: the server converts it once it is sent. */
  cad: boolean
  /** Message of a failed upload, shown until the next one. */
  error?: string
}

interface ModelUploadState {
  /** 3D model uploads still running (sending or being stored by the server). */
  activeUploads: number
  /** Uploads started from a widget's inspector, by widget id. */
  widgetUploads: Record<string, WidgetModelUpload>
  begin: () => void
  end: () => void
  setWidgetUpload: (widgetId: string, upload: WidgetModelUpload | undefined) => void
}

/**
 * Running 3D model uploads: leaving the designer warns that the model would
 * not be placed, and a widget shows its upload again when it is reselected.
 */
export const useModelUploadStore = create<ModelUploadState>()((set) => ({
  activeUploads: 0,
  widgetUploads: {},
  begin: () => set((state) => ({ activeUploads: state.activeUploads + 1 })),
  end: () => set((state) => ({ activeUploads: Math.max(0, state.activeUploads - 1) })),
  setWidgetUpload: (widgetId, upload) =>
    set((state) => {
      const widgetUploads = { ...state.widgetUploads }
      if (upload) widgetUploads[widgetId] = upload
      else delete widgetUploads[widgetId]
      return { widgetUploads }
    }),
}))

export function hasActiveModelUploads() {
  return useModelUploadStore.getState().activeUploads > 0
}
