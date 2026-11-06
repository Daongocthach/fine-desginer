import { bundleScript } from '../utils/script-bundle.utils'
import { SCRIPT_HOST_CHANNEL, scriptHostDocument } from '../utils/script-host-document.utils'
import { allowedWidgetProps, withWidgetProps, type ScriptWidgetProps } from './script-widgets'

/** A run of an exported function of a project script. */
export interface ScriptRunRequest {
  assetId: string
  fn: string
  args?: Record<string, unknown>
  event: { type: string; targetId?: string; value?: unknown; checked?: boolean; tagId?: string }
  /** Bound values of the calling widget. */
  values?: Record<string, unknown>
  widget?: { id: string; name: string }
  /** Tags `ctx.readTag` sees (snapshot at the start of the run). */
  readTagIds?: string[]
  /** Tags `ctx.writeTag` may write; any other write is refused. */
  writeTagIds?: string[]
  /** What triggered the run, shown in the console (e.g. "Pump 1 · CLICK"). */
  source?: string
}

/** What a script may do on the page; every write goes through the page's server writers. */
export interface ScriptHostBridge {
  readTags(tagIds: readonly string[]): Record<string, unknown>
  writeTag(tagId: string, value: unknown): Promise<void>
  getVar(name: string): Promise<unknown>
  setVar(name: string, value: unknown): Promise<void>
  login?(
    username: string,
    password: string,
  ): Promise<{ username: string; displayName: string | null; role: string | null } | null>
  getWidgetValue?(target: string): Promise<unknown> | unknown
  setWidgetValue?(target: string, value: unknown): void
  navigate(screenId: string): void
  openPopup(popupId: string): void
  closePopup(): void
  /** Calls `listener` when tag values change, so open sessions get them; returns the unsubscribe. */
  subscribeTags?(listener: () => void): () => void
}

export interface ScriptAsset {
  id: string
  name: string
  kind: string
  source: string
}

export type ScriptConsoleLevel = 'log' | 'info' | 'warn' | 'error' | 'command'

export interface ScriptConsoleEntry {
  id: number
  at: number
  level: ScriptConsoleLevel
  text: string
  assetId?: string
  assetName?: string
  fn?: string
  source?: string
  durationMs?: number
}

/** Texts of the host, translated by the page. */
export interface ScriptHostMessages {
  timeout: (seconds: number) => string
  reset: string
  scriptNotFound: string
  writeNotAllowed: (tagId: string) => string
  unavailable: string
  loginOnlyInRuntime?: string
}

export const DEFAULT_SCRIPT_HOST_MESSAGES: ScriptHostMessages = {
  timeout: (seconds) => `The script did not finish within ${seconds} s`,
  reset: 'The script stopped responding; the script frame was restarted',
  scriptNotFound: 'The script does not exist',
  writeNotAllowed: (tagId) => `writeTag: tag ${tagId} is not in the tags this action may write`,
  unavailable: 'Not available here',
  loginOnlyInRuntime: 'ctx.login() chỉ chạy ở runtime/preview',
}

export const SCRIPT_TIMEOUT_MS = 10_000
export const SCRIPT_RESET_MS = 30_000
export const SCRIPT_CONSOLE_LIMIT = 200
/** How often a frame with open sessions is checked for an endless loop. */
export const SCRIPT_WATCHDOG_MS = 5_000

export interface ScriptHostOptions {
  /** `mock`: writes, variables and navigation are only recorded in the console. */
  mode: 'live' | 'mock'
  screen: { id: string; name: string }
  getAssets: () => readonly ScriptAsset[]
  getBridge: () => ScriptHostBridge | null
  messages?: ScriptHostMessages
  /** Errors of runs (the runtime shows them as toasts). */
  onError?: (message: string, request: ScriptRunRequest) => void
  timeoutMs?: number
  resetMs?: number
  /** Where the hidden frame is attached (document.body by default). */
  container?: () => HTMLElement
}

/** Tiny external store for useSyncExternalStore. */
export class Store<T> {
  private listeners = new Set<() => void>()
  constructor(private value: T) {}
  get = () => this.value
  set(value: T) {
    this.value = value
    this.listeners.forEach((listener) => listener())
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
}

interface PendingRun {
  request: ScriptRunRequest
  resolve: () => void
  reject: (error: Error) => void
  timeout: ReturnType<typeof setTimeout>
  reset: ReturnType<typeof setTimeout>
  settled: boolean
}

type FrameMessage = { channel: string; type: string; [key: string]: unknown }

/**
 * Runs the scripts of one screen in one hidden sandboxed frame (opaque
 * origin). Scripts load on first use, each exactly once with the scripts it
 * imports. A run that takes over 10 s is reported as failed; a frame that
 * does not answer for 30 s is replaced.
 */
export class ScriptHostController {
  readonly console = new Store<readonly ScriptConsoleEntry[]>([])
  /** Props scripts set on widgets, by widget id or name (see script-widgets). */
  readonly widgets = new Store<ReadonlyMap<string, ScriptWidgetProps>>(new Map())
  private frame: HTMLIFrameElement | null = null
  private ready = false
  private queue: FrameMessage[] = []
  private loaded = new Set<string>()
  private runs = new Map<string, PendingRun>()
  /** Runs that registered listeners: they stay open until the screen closes. */
  private sessions = new Map<string, { request: ScriptRunRequest; sent: Record<string, string> }>()
  private unsubscribeTags: (() => void) | undefined
  private watchdog: ReturnType<typeof setInterval> | undefined
  private pingSentAt: number | undefined
  private callSeq = 0
  private logSeq = 0
  private disposed = false
  private readonly messages: ScriptHostMessages

  constructor(private readonly options: ScriptHostOptions) {
    this.messages = { ...DEFAULT_SCRIPT_HOST_MESSAGES, ...(options.messages ?? {}) }
    window.addEventListener('message', this.receive)
  }

  /** Number of frames this host created (diagnostics and tests). */
  framesCreated = 0

  get mode() {
    return this.options.mode
  }

  run(request: ScriptRunRequest): Promise<void> {
    if (this.disposed) return Promise.reject(new Error(this.messages.unavailable))
    const asset = this.options.getAssets().find((item) => item.id === request.assetId && item.kind === 'SCRIPT')
    if (!asset) return this.fail(request, new Error(this.messages.scriptNotFound))
    let modules
    try {
      const scripts = this.options.getAssets().filter((item) => item.kind === 'SCRIPT')
      modules = bundleScript(scripts, asset.id).filter((module) => !this.loaded.has(module.id))
    } catch (error) {
      return this.fail(request, error instanceof Error ? error : new Error(String(error)))
    }
    this.ensureFrame()
    if (modules.length) {
      modules.forEach((module) => this.loaded.add(module.id))
      this.post({ channel: SCRIPT_HOST_CHANNEL, type: 'load', modules })
    }
    const callId = `c${++this.callSeq}`
    const bridge = this.options.getBridge()
    const tagIds = [...new Set([...(request.readTagIds ?? []), ...(request.writeTagIds ?? [])])]
    return new Promise<void>((resolve, reject) => {
      const timeoutMs = this.options.timeoutMs ?? SCRIPT_TIMEOUT_MS
      const pending: PendingRun = {
        request,
        resolve,
        reject,
        settled: false,
        timeout: setTimeout(() => this.expire(callId, this.messages.timeout(timeoutMs / 1000)), timeoutMs),
        // Still running long after its timeout: the frame is stuck (endless loop).
        reset: setTimeout(() => this.reset(), this.options.resetMs ?? SCRIPT_RESET_MS),
      }
      this.runs.set(callId, pending)
      this.post({
        channel: SCRIPT_HOST_CHANNEL,
        type: 'run',
        callId,
        assetId: asset.id,
        fn: request.fn,
        ctx: {
          event: request.event,
          args: request.args ?? {},
          values: request.values ?? {},
          widget: request.widget,
          screen: this.options.screen,
          tags: bridge && tagIds.length ? bridge.readTags(tagIds) : {},
        },
      })
    })
  }

  clearConsole() {
    this.console.set([])
  }

  private releaseTimer: ReturnType<typeof setTimeout> | undefined

  /** Keeps the host alive (a mounted provider); cancels a pending release. */
  retain() {
    clearTimeout(this.releaseTimer)
    this.releaseTimer = undefined
  }

  /**
   * Disposes the host soon unless it is retained again first (a remount, such
   * as React's development double effects, keeps the same frame).
   */
  release(graceMs = 0) {
    clearTimeout(this.releaseTimer)
    this.releaseTimer = setTimeout(() => this.dispose(graceMs), 0)
  }

  /** Removes the frame. `graceMs` lets runs started just before (SCREEN_CLOSE) finish. */
  dispose(graceMs = 0) {
    if (this.disposed) return
    this.disposed = true
    const frame = this.frame
    const open = this.sessions.size > 0
    // `ctx.onClose` callbacks run (and may write) before the frame goes.
    if (open) this.post({ channel: SCRIPT_HOST_CHANNEL, type: 'close' })
    const finish = () => {
      this.stopSessions()
      window.removeEventListener('message', this.receive)
      frame?.remove()
      for (const callId of [...this.runs.keys()]) this.finish(callId, this.messages.unavailable)
    }
    if (graceMs > 0 && (this.runs.size || open)) setTimeout(finish, graceMs)
    else finish()
  }

  log(entry: Omit<ScriptConsoleEntry, 'id' | 'at'>) {
    const next = [...this.console.get(), { ...entry, id: ++this.logSeq, at: Date.now() }]
    this.console.set(next.length > SCRIPT_CONSOLE_LIMIT ? next.slice(next.length - SCRIPT_CONSOLE_LIMIT) : next)
  }

  private fail(request: ScriptRunRequest, error: Error) {
    this.report(request, error.message)
    return Promise.reject(error)
  }

  private report(request: ScriptRunRequest, message: string, durationMs?: number) {
    this.log({ level: 'error', text: message, ...this.origin(request), durationMs })
    this.options.onError?.(message, request)
  }

  private origin(request: ScriptRunRequest) {
    const asset = this.options.getAssets().find((item) => item.id === request.assetId)
    return { assetId: request.assetId, assetName: asset?.name, fn: request.fn, source: request.source }
  }

  private ensureFrame() {
    if (this.frame) return
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.setAttribute('referrerpolicy', 'no-referrer')
    frame.setAttribute('aria-hidden', 'true')
    frame.setAttribute('tabindex', '-1')
    frame.setAttribute('title', 'scripts')
    frame.dataset.scriptHost = this.options.screen.id
    frame.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden'
    frame.srcdoc = scriptHostDocument()
    this.ready = false
    this.frame = frame
    this.framesCreated += 1
    ;(this.options.container?.() ?? document.body).appendChild(frame)
  }

  private post(message: FrameMessage) {
    if (!this.ready || !this.frame?.contentWindow) {
      this.queue.push(message)
      return
    }
    this.frame.contentWindow.postMessage(message, '*')
  }

  /** Ends the sessions a widget opened (it left the screen): its `ctx.onClose` callbacks run. */
  endWidget(widgetId: string) {
    for (const [callId, { request }] of this.sessions)
      if (request.widget?.id === widgetId) {
        this.sessions.delete(callId)
        this.post({ channel: SCRIPT_HOST_CHANNEL, type: 'end', callId })
      }
    if (!this.sessions.size) this.stopSessions()
  }

  /** Sends changed tag values to the sessions that read them. */
  pushTags() {
    const bridge = this.options.getBridge()
    if (!bridge) return
    for (const [callId, session] of this.sessions) {
      const ids = session.request.readTagIds ?? []
      if (!ids.length) continue
      const changed: Record<string, unknown> = {}
      for (const [tagId, value] of Object.entries(bridge.readTags(ids))) {
        const text = JSON.stringify(value ?? null)
        if (session.sent[tagId] === text) continue
        session.sent[tagId] = text
        changed[tagId] = value
      }
      if (Object.keys(changed).length) this.post({ channel: SCRIPT_HOST_CHANNEL, type: 'tags', callId, tags: changed })
    }
  }

  private openSession(callId: string, request: ScriptRunRequest) {
    const bridge = this.options.getBridge()
    const ids = request.readTagIds ?? []
    const start = bridge && ids.length ? bridge.readTags(ids) : {}
    const sent = Object.fromEntries(Object.entries(start).map(([id, value]) => [id, JSON.stringify(value ?? null)]))
    this.sessions.set(callId, { request, sent })
    if (!this.unsubscribeTags && bridge?.subscribeTags)
      this.unsubscribeTags = bridge.subscribeTags(() => this.pushTags())
    // A listener stuck in an endless loop never answers a ping: the frame is replaced.
    this.watchdog ??= setInterval(() => {
      const now = Date.now()
      if (this.pingSentAt === undefined) {
        this.pingSentAt = now
        this.post({ channel: SCRIPT_HOST_CHANNEL, type: 'ping' })
      } else if (now - this.pingSentAt >= (this.options.resetMs ?? SCRIPT_RESET_MS)) this.reset()
    }, SCRIPT_WATCHDOG_MS)
    // Values that changed while the run was going are sent now.
    this.pushTags()
  }

  private stopSessions() {
    this.sessions.clear()
    this.unsubscribeTags?.()
    this.unsubscribeTags = undefined
    clearInterval(this.watchdog)
    this.watchdog = undefined
    this.pingSentAt = undefined
  }

  /** Drops the frame so the next run loads every script again (an edited test-run source). */
  restart() {
    for (const callId of [...this.runs.keys()]) this.finish(callId, this.messages.reset)
    this.stopSessions()
    this.frame?.remove()
    this.frame = null
    this.ready = false
    this.queue = []
    this.loaded.clear()
  }

  private reset() {
    const stuck = [...this.runs.keys()]
    // Listeners of open sessions died with the frame: say so where they came from.
    for (const { request } of this.sessions.values()) this.report(request, this.messages.reset)
    this.stopSessions()
    this.frame?.remove()
    this.frame = null
    this.ready = false
    this.queue = []
    this.loaded.clear()
    for (const callId of stuck) this.finish(callId, this.messages.reset)
    this.log({ level: 'warn', text: this.messages.reset })
  }

  /** Rejects/resolves the caller once; a timed-out run stays tracked until the frame answers or is reset. */
  private settleCaller(pending: PendingRun, error?: string, durationMs?: number) {
    if (pending.settled) return
    pending.settled = true
    clearTimeout(pending.timeout)
    if (error) {
      this.report(pending.request, error, durationMs)
      pending.reject(new Error(error))
    } else {
      this.log({ level: 'info', text: `${pending.request.fn}()`, ...this.origin(pending.request), durationMs })
      pending.resolve()
    }
  }

  /** The run took longer than the timeout: report it, keep waiting for the frame. */
  private expire(callId: string, error: string) {
    const pending = this.runs.get(callId)
    if (pending) this.settleCaller(pending, error)
  }

  /** The frame answered (or will never answer): forget the run. */
  private finish(callId: string, error?: string, durationMs?: number, keep = false) {
    const pending = this.runs.get(callId)
    if (!pending) return
    clearTimeout(pending.timeout)
    clearTimeout(pending.reset)
    this.runs.delete(callId)
    if (keep && !error && !this.disposed) this.openSession(callId, pending.request)
    this.settleCaller(pending, error, durationMs)
  }

  private receive = (event: MessageEvent) => {
    const frame = this.frame
    if (!frame || event.source !== frame.contentWindow || event.origin !== 'null') return
    const message = event.data as FrameMessage | null
    if (!message || message.channel !== SCRIPT_HOST_CHANNEL) return
    if (message.type === 'ready') {
      this.ready = true
      const queued = this.queue
      this.queue = []
      queued.forEach((item) => frame.contentWindow?.postMessage(item, '*'))
      return
    }
    if (message.type === 'log') {
      const level = (['log', 'info', 'warn', 'error'] as const).find((item) => item === message.level) ?? 'log'
      this.log({ level, text: (message.args as string[] | undefined)?.join(' ') ?? '' })
      return
    }
    const callId = String(message.callId ?? '')
    if (message.type === 'result') {
      this.finish(
        callId,
        typeof message.error === 'string' ? message.error : undefined,
        Number(message.durationMs) || 0,
        message.keep === true,
      )
      return
    }
    if (message.type === 'pong') {
      this.pingSentAt = undefined
      return
    }
    if (message.type === 'ended') {
      this.sessions.delete(callId)
      if (!this.sessions.size) this.stopSessions()
      return
    }
    const request = this.runs.get(callId)?.request ?? this.sessions.get(callId)?.request
    if (!request) return
    if (message.type === 'error') {
      this.report(request, String(message.error ?? ''))
      return
    }
    const args = Array.isArray(message.args) ? message.args : []
    if (message.type === 'notify') this.notify(request, String(message.op), args)
    if (message.type === 'call') void this.call(request, Number(message.replyId), String(message.op), args)
  }

  private notify(request: ScriptRunRequest, op: string, args: unknown[]) {
    const origin = this.origin(request)
    if (op === 'log') {
      this.log({ level: 'log', text: args.map(String).join(' '), ...origin })
      return
    }
    const mock = this.options.mode === 'mock'
    const bridge = this.options.getBridge()
    if (op === 'setText' || op === 'widget') {
      // `ctx.setText(text)` and `ctx.widget()` name the calling widget.
      const target = op === 'widget' && typeof args[0] === 'string' && args[0] ? args[0] : request.widget?.id
      const props =
        op === 'setText' ? { text: String(args[0] ?? '') } : args[1] === null ? null : allowedWidgetProps(args[1])
      if (target) {
        this.widgets.set(withWidgetProps(this.widgets.get(), target, props))
        if (props && 'value' in props && bridge?.setWidgetValue) {
          bridge.setWidgetValue(target, props.value)
        }
      }
      if (mock)
        this.log({ level: 'command', text: `${op}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`, ...origin })
      return
    }
    if (mock || !bridge) {
      this.log({ level: 'command', text: `${op}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`, ...origin })
      return
    }
    if (op === 'navigate' && typeof args[0] === 'string') bridge.navigate(args[0])
    if (op === 'openPopup' && typeof args[0] === 'string') bridge.openPopup(args[0])
    if (op === 'closePopup') bridge.closePopup()
  }

  private async call(request: ScriptRunRequest, replyId: number, op: string, args: unknown[]) {
    const reply = (value?: unknown, error?: string) =>
      this.post({ channel: SCRIPT_HOST_CHANNEL, type: 'reply', replyId, value, error })
    const origin = this.origin(request)
    const command =
      op === 'login'
        ? `login(${JSON.stringify(args[0])}, "••••")`
        : op === 'widgetValue'
          ? `widget(${JSON.stringify(args[0] || request.widget?.id || '')}).value()`
          : `${op}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`
    // Live runs only write the tags the action declares.
    if (this.options.mode === 'live' && op === 'writeTag' && !(request.writeTagIds ?? []).includes(String(args[0]))) {
      reply(undefined, this.messages.writeNotAllowed(String(args[0])))
      return
    }
    const bridge = this.options.getBridge()
    if (this.options.mode === 'mock' || !bridge) {
      if (op === 'login') {
        this.log({
          level: 'warn',
          text: this.messages.loginOnlyInRuntime ?? DEFAULT_SCRIPT_HOST_MESSAGES.loginOnlyInRuntime!,
          ...origin,
        })
        reply(null)
        return
      }
      // Test run: nothing is written, the command is recorded.
      this.log({ level: 'command', text: command, ...origin })
      if (this.options.mode === 'mock') reply(op === 'getVar' || op === 'widgetValue' ? null : undefined)
      else reply(undefined, this.messages.unavailable)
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
      } else throw new Error(this.messages.unavailable)
      reply()
    } catch (error) {
      reply(undefined, (error instanceof Error ? error.message : String(error)).slice(0, 500))
    }
  }
}
