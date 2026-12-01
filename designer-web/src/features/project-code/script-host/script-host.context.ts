import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import type { ScriptConsoleEntry, ScriptHostController } from './script-host'
import { widgetPropsOf, type ScriptWidgetProps } from './script-widgets'

/**
 * Script host of the screen (preview, runtime, test runs). Null on the design
 * canvas: widgets there never run scripts.
 */
export const ScriptHostContext = createContext<ScriptHostController | null>(null)

export function useScriptHost(): ScriptHostController | null {
  return useContext(ScriptHostContext)
}

const NO_WIDGETS: ReadonlyMap<string, ScriptWidgetProps> = new Map()
const NO_ENTRIES: readonly ScriptConsoleEntry[] = []
const noop = () => () => undefined

/** Props scripts set on the screen's widgets, by widget id or name; empty without a host. */
export function useScriptWidgetMap(): ReadonlyMap<string, ScriptWidgetProps> {
  const host = useScriptHost()
  return useSyncExternalStore(
    host?.widgets.subscribe ?? noop,
    host?.widgets.get ?? (() => NO_WIDGETS),
    () => NO_WIDGETS,
  )
}

/** Props scripts set on a widget (`ctx.widget(...).set`, `ctx.setText`); undefined until then. */
export function useScriptWidgetProps(widget: { id: string; name?: string | null }): ScriptWidgetProps | undefined {
  const host = useScriptHost()
  const map = useSyncExternalStore(
    host?.widgets.subscribe ?? noop,
    host?.widgets.get ?? (() => NO_WIDGETS),
    () => NO_WIDGETS,
  )
  return useMemo(() => widgetPropsOf(map, widget), [map, widget])
}

/** Console entries of a host (logs, errors, durations), newest last. */
export function useScriptConsole(host: ScriptHostController | null): readonly ScriptConsoleEntry[] {
  return useSyncExternalStore(
    host?.console.subscribe ?? noop,
    host?.console.get ?? (() => NO_ENTRIES),
    () => NO_ENTRIES,
  )
}
