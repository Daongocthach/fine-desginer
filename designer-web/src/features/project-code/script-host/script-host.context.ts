import { createContext, useContext, useSyncExternalStore } from 'react'
import type { ScriptConsoleEntry, ScriptHostController } from './script-host'

/**
 * Script host of the screen (preview, runtime, test runs). Null on the design
 * canvas: widgets there never run scripts.
 */
export const ScriptHostContext = createContext<ScriptHostController | null>(null)

export function useScriptHost(): ScriptHostController | null {
  return useContext(ScriptHostContext)
}

const NO_TEXTS: ReadonlyMap<string, string> = new Map()
const NO_ENTRIES: readonly ScriptConsoleEntry[] = []
const noop = () => () => undefined

/** Text a script set on a widget with `ctx.setText`; undefined until then. */
export function useScriptText(widgetId: string): string | undefined {
  const host = useScriptHost()
  const texts = useSyncExternalStore(host?.texts.subscribe ?? noop, host?.texts.get ?? (() => NO_TEXTS), () => NO_TEXTS)
  return texts.get(widgetId)
}

/** Console entries of a host (logs, errors, durations), newest last. */
export function useScriptConsole(host: ScriptHostController | null): readonly ScriptConsoleEntry[] {
  return useSyncExternalStore(
    host?.console.subscribe ?? noop,
    host?.console.get ?? (() => NO_ENTRIES),
    () => NO_ENTRIES,
  )
}
