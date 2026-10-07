import { createContext, useContext } from 'react'

export const WidgetSampleModeContext = createContext<boolean>(false)

export function useWidgetSampleMode(runtime?: boolean): boolean {
  const sampleMode = useContext(WidgetSampleModeContext)
  if (runtime) {
    return sampleMode
  }
  return true
}
