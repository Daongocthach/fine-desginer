import { createContext, useContext } from 'react'

export const DesignerSaveFlushContext = createContext<(() => void) | null>(null)

export function useDesignerSaveFlush(): (() => void) | null {
  return useContext(DesignerSaveFlushContext)
}
