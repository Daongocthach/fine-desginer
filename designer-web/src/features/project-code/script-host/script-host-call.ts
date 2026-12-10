import type { ScriptFetcher, ScriptFetchOptions } from '../services/script-http-api.service'
import type { ScriptConsoleLevel, ScriptHostBridge, ScriptHostMessages, ScriptRunRequest } from './script-host'

/** What the answer to a call of a script frame needs from its host. */
export interface ScriptCallDeps {
  /** `mock` (test run): nothing is written, the command is recorded. */
  mode: 'live' | 'mock'
  bridge: ScriptHostBridge | null
  /** Calls a project HTTP API by its datasource name with optional `{{name}}` values (`ctx.api`); absent where it is not available. */
  callApi?: (name: string, vars?: Record<string, unknown>) => Promise<unknown>
  /** Proxies an ad-hoc HTTP request (`ctx.fetch`); absent where it is not available. */
  fetchHttp?: ScriptFetcher
  messages: ScriptHostMessages
  loginOnlyInRuntime: string
  reply: (value?: unknown, error?: string) => void
  log: (level: ScriptConsoleLevel, text: string) => void
}

/** Answers one call of a script frame: writes, variables, login, widget values and `ctx.api`. */
export async function answerScriptCall(
  deps: ScriptCallDeps,
  request: ScriptRunRequest,
  op: string,
  args: unknown[],
): Promise<void> {
  const { reply } = deps
  const command =
    op === 'login'
      ? `login(${JSON.stringify(args[0])}, "••••")`
      : op === 'widgetValue'
        ? `widget(${JSON.stringify(args[0] || request.widget?.id || '')}).value()`
        : op === 'api'
          ? apiCommand(args)
          : op === 'fetch'
            ? fetchCommand(args)
            : `${op}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`
  if (op === 'api') {
    await answerApiCall(deps, command, String(args[0]), plainVars(args[1]))
    return
  }
  if (op === 'fetch') {
    await answerFetchCall(deps, command, String(args[0] ?? ''), plainVars(args[1]) as ScriptFetchOptions | undefined)
    return
  }
  // Live runs only write the tags the action declares.
  if (deps.mode === 'live' && op === 'writeTag' && !(request.writeTagIds ?? []).includes(String(args[0]))) {
    reply(undefined, deps.messages.writeNotAllowed(String(args[0])))
    return
  }
  const bridge = deps.bridge
  if (deps.mode === 'mock' || !bridge) {
    if (op === 'login') {
      deps.log('warn', deps.loginOnlyInRuntime)
      reply(null)
      return
    }
    // Test run: nothing is written, the command is recorded.
    deps.log('command', command)
    if (deps.mode === 'mock') reply(op === 'getVar' || op === 'widgetValue' ? null : undefined)
    else reply(undefined, deps.messages.unavailable)
    return
  }
  try {
    if (op === 'writeTag') await bridge.writeTag(String(args[0]), args[1])
    else if (op === 'setVar') await bridge.setVar(String(args[0]), args[1])
    else if (op === 'getVar') {
      reply(await bridge.getVar(String(args[0])))
      return
    } else if (op === 'login') {
      const user = bridge.login ? await bridge.login(String(args[0]), String(args[1])) : null
      reply(user)
      return
    } else if (op === 'widgetValue') {
      const target = (typeof args[0] === 'string' && args[0]) || (request.widget?.id ?? '')
      const val = bridge.getWidgetValue ? await bridge.getWidgetValue(target) : null
      reply(val)
      return
    } else throw new Error(deps.messages.unavailable)
    reply()
  } catch (error) {
    reply(undefined, (error instanceof Error ? error.message : String(error)).slice(0, 500))
  }
}

/** `api("name")`, or `api("name", {...})` when the script passed values. */
function apiCommand(args: unknown[]): string {
  const vars = plainVars(args[1])
  const values = vars ? `, ${JSON.stringify(vars)}` : ''
  return `api(${JSON.stringify(String(args[0]))}${values})`
}

/** The `vars` of a call when it is a plain object; anything else means no values. */
function plainVars(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  return Object.keys(value).length ? (value as Record<string, unknown>) : undefined
}

/** `ctx.api(name, vars?)`: the value is the JSON the HTTP API returned; a failure reaches the script as its error. */
async function answerApiCall(
  deps: ScriptCallDeps,
  command: string,
  name: string,
  vars: Record<string, unknown> | undefined,
) {
  if (!deps.callApi) {
    deps.reply(undefined, deps.messages.unavailable)
    return
  }
  if (deps.mode === 'mock') deps.log('command', command)
  let value: unknown
  try {
    value = vars === undefined ? await deps.callApi(name) : await deps.callApi(name, vars)
  } catch (error) {
    deps.reply(undefined, (error instanceof Error ? error.message : String(error)).slice(0, 500))
    return
  }
  deps.reply(value)
}

/** `fetch("https://...")`, or `fetch("POST", "https://...")` when a method is passed. */
function fetchCommand(args: unknown[]): string {
  const url = String(args[0] ?? '')
  const opts = plainVars(args[1])
  const method = typeof opts?.method === 'string' && opts.method.trim() ? opts.method.trim().toUpperCase() : ''
  return method ? `fetch(${JSON.stringify(method)}, ${JSON.stringify(url)})` : `fetch(${JSON.stringify(url)})`
}

/** `ctx.fetch(url, options?)`: proxies the HTTP request through the backend; a transport failure rejects. */
async function answerFetchCall(
  deps: ScriptCallDeps,
  command: string,
  url: string,
  options: ScriptFetchOptions | undefined,
) {
  if (!deps.fetchHttp) {
    deps.reply(undefined, deps.messages.unavailable)
    return
  }
  if (deps.mode === 'mock') deps.log('command', command)
  try {
    const result = options === undefined ? await deps.fetchHttp(url) : await deps.fetchHttp(url, options)
    deps.reply(result)
  } catch (error) {
    deps.reply(undefined, (error instanceof Error ? error.message : String(error)).slice(0, 500))
  }
}
