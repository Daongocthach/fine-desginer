import { createContext, useContext } from 'react'
import type { ScriptFetcher } from '../services/script-http-api.service'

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

/**
 * The page's ad-hoc HTTP fetch proxy for HTML widgets (`fine.fetch`), provided by
 * the screen's ScriptHost or Simulator. Undefined where fetch proxy is unavailable.
 */
export const HtmlFetchContext = createContext<ScriptFetcher | undefined>(undefined)

export function useHtmlFetch(): ScriptFetcher | undefined {
  return useContext(HtmlFetchContext)
}
