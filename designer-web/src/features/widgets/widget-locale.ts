import { createContext, useContext } from 'react'

export const WidgetLocaleContext = createContext<string | undefined>(undefined)

export function useWidgetLocale() {
  return useContext(WidgetLocaleContext)
}
