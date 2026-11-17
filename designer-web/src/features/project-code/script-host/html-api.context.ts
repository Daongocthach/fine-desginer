import { createContext, useContext } from 'react'

/** Calls a saved HTTP API of the project by name (designer or runtime endpoint). */
export type ProjectApiCaller = (name: string, vars?: Record<string, unknown>) => Promise<unknown>

/**
 * The page's HTTP API caller for HTML widgets (`fine.api`), provided by the
 * screen's ScriptHost. Undefined where API calls are unavailable.
 */
export const HtmlApiContext = createContext<ProjectApiCaller | undefined>(undefined)

export function useHtmlApi(): ProjectApiCaller | undefined {
  return useContext(HtmlApiContext)
}
