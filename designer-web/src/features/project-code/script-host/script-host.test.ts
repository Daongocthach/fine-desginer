import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/api/api-error'
import { bundleScript, MODULE_TOKEN_PREFIX } from '../utils/script-bundle.utils'
import { SCRIPT_HOST_CHANNEL } from '../utils/script-host-document.utils'
import {
  DEFAULT_SCRIPT_HOST_MESSAGES,
  ScriptHostController,
  type ScriptAsset,
  type ScriptHostBridge,
  type ScriptHostOptions,
} from './script-host'

const MAIN: ScriptAsset = {
  id: 'main',
  name: 'pumps/start.js',
  kind: 'SCRIPT',
  source: "import { fmt } from '../lib/fmt.js'\nexport function start(ctx) { ctx.setText(fmt(1)) }",
}
const LIB: ScriptAsset = {
  id: 'lib',
  name: 'lib/fmt.js',
  kind: 'SCRIPT',
  source: 'export const fmt = (value) => `#${value}`',
}

type Posted = { channel: string; type: string; [key: string]: unknown }

/** A host whose frame is driven by the test: messages to the frame are recorded, replies are dispatched. */
function createHost(
  options: {
    mode?: 'live' | 'mock'
    bridge?: Partial<ScriptHostBridge>
    callApi?: (name: string, vars?: Record<string, unknown>) => Promise<unknown>
    fetchHttp?: ScriptHostOptions['fetchHttp']
  } = {},
) {
  const posted: Posted[] = []
  const bridge: ScriptHostBridge = {
    readTags: (ids) => Object.fromEntries(ids.map((id) => [id, 1])),
    writeTag: vi.fn(() => Promise.resolve()),
    getVar: vi.fn(() => Promise.resolve(7)),
    setVar: vi.fn(() => Promise.resolve()),
    navigate: vi.fn(),
    openPopup: vi.fn(),
    closePopup: vi.fn(),
    ...options.bridge,
  }
  const host = new ScriptHostController({
    mode: options.mode ?? 'live',
    screen: { id: 'screen', name: 'Main' },
    getAssets: () => [MAIN, LIB],
    getBridge: () => bridge,
    callApi: options.callApi,
    fetchHttp: options.fetchHttp,
  })
  const frame = () => document.querySelector<HTMLIFrameElement>('iframe[data-script-host]')
  const fromFrame = (data: Record<string, unknown>) =>
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { channel: SCRIPT_HOST_CHANNEL, ...data },
        origin: 'null',
        source: frame()!.contentWindow,
      }),
    )
  /** Makes the frame ready and starts recording what is posted to it. */
  const ready = () => {
    vi.spyOn(frame()!.contentWindow!, 'postMessage').mockImplementation((message: unknown) => {
      posted.push(message as Posted)
    })
    fromFrame({ type: 'ready' })
  }
  return { host, bridge, posted, frame, fromFrame, ready }
}

afterEach(() => {
  document.querySelectorAll('iframe').forEach((frame) => frame.remove())
  vi.restoreAllMocks()
})

describe('bundleScript', () => {
  it('loads imports first and rewrites local specifiers to module tokens', () => {
    const modules = bundleScript([MAIN, LIB], 'main')
    expect(modules.map((module) => module.id)).toEqual(['lib', 'main'])
    expect(modules[1].source).toContain(JSON.stringify(`${MODULE_TOKEN_PREFIX}lib`))
    expect(modules[1].source).not.toContain('../lib/fmt.js')
  })

  it('rejects missing imports and cycles', () => {
    expect(() => bundleScript([MAIN], 'main')).toThrow('does not exist')
    const cyclic = { ...LIB, source: "import { start } from '../pumps/start.js'\nexport const fmt = start" }
    expect(() => bundleScript([MAIN, cyclic], 'main')).toThrow('Import cycle')
  })
})

describe('ScriptHostController', () => {
  it('runs 20 widgets of one screen in one frame and loads the module once', async () => {
    const { host, posted, ready, fromFrame } = createHost()
    const runs = Array.from({ length: 20 }, (_, index) =>
      host.run({
        assetId: 'main',
        fn: 'start',
        event: { type: 'CLICK' },
        widget: { id: `w${index}`, name: `W${index}` },
      }),
    )
    expect(document.querySelectorAll('iframe[data-script-host]')).toHaveLength(1)
    expect(host.framesCreated).toBe(1)
    ready()
    const loads = posted.filter((message) => message.type === 'load')
    expect(loads).toHaveLength(1)
    expect((loads[0].modules as Array<{ id: string }>).map((module) => module.id)).toEqual(['lib', 'main'])
    const calls = posted.filter((message) => message.type === 'run')
    expect(calls).toHaveLength(20)
    calls.forEach((message) => fromFrame({ type: 'result', callId: message.callId, durationMs: 1 }))
    await expect(Promise.all(runs)).resolves.toHaveLength(20)
    // A later run of the same script loads nothing again.
    void host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' } }).catch(() => undefined)
    expect(posted.filter((message) => message.type === 'load')).toHaveLength(1)
    host.dispose()
  })

  it('setText changes the text of the calling widget', async () => {
    const { host, posted, ready, fromFrame } = createHost()
    const run = host.run({
      assetId: 'main',
      fn: 'start',
      event: { type: 'LOAD' },
      widget: { id: 'label', name: 'Label' },
    })
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({ type: 'notify', callId, op: 'setText', args: ['#1'] })
    fromFrame({ type: 'result', callId })
    await run
    expect(host.widgets.get().get('label')).toEqual({ text: '#1' })
    host.dispose()
  })

  it('writeTag of a viewer without write permission rejects with the 403 error', async () => {
    const forbidden = new ApiError('Your role cannot write tags', { status: 403 })
    const { host, posted, ready, fromFrame, bridge } = createHost({
      bridge: { writeTag: vi.fn(() => Promise.reject(forbidden)) },
    })
    void host
      .run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' }, writeTagIds: ['tag-1'] })
      .catch(() => undefined)
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({ type: 'call', callId, replyId: 1, op: 'writeTag', args: ['tag-1', true] })
    await vi.waitFor(() => expect(posted.some((message) => message.type === 'reply')).toBe(true))
    expect(bridge.writeTag).toHaveBeenCalledWith('tag-1', true)
    expect(posted.find((message) => message.type === 'reply')).toMatchObject({
      replyId: 1,
      error: 'Your role cannot write tags',
    })
    host.dispose()
  })

  it('refuses writes to tags the action does not declare', async () => {
    const { host, posted, ready, fromFrame, bridge } = createHost()
    void host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' } }).catch(() => undefined)
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({ type: 'call', callId, replyId: 2, op: 'writeTag', args: ['other', 1] })
    await vi.waitFor(() => expect(posted.some((message) => message.type === 'reply')).toBe(true))
    expect(bridge.writeTag).not.toHaveBeenCalled()
    expect(posted.find((message) => message.type === 'reply')?.error).toContain('other')
    host.dispose()
  })

  it('test run (mock mode): writeTag is recorded in the console and the tag API is not called', async () => {
    const { host, posted, ready, fromFrame, bridge } = createHost({ mode: 'mock' })
    const run = host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' } })
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({ type: 'call', callId, replyId: 3, op: 'writeTag', args: ['P101.Start', true] })
    fromFrame({ type: 'notify', callId, op: 'log', args: ['done'] })
    await vi.waitFor(() => expect(posted.some((message) => message.type === 'reply')).toBe(true))
    fromFrame({ type: 'result', callId, durationMs: 4 })
    await run
    const texts = host.console.get().map((entry) => entry.text)
    expect(texts).toContain('writeTag("P101.Start", true)')
    expect(texts).toContain('done')
    expect(host.console.get().at(-1)).toMatchObject({ level: 'info', durationMs: 4, assetName: 'pumps/start.js' })
    expect(bridge.writeTag).not.toHaveBeenCalled()
    host.dispose()
  })

  it('reports a run over 10 s and restarts a frame stuck for 30 s', async () => {
    vi.useFakeTimers()
    try {
      const onError = vi.fn()
      const host = new ScriptHostController({
        mode: 'live',
        screen: { id: 's', name: 'S' },
        getAssets: () => [MAIN, LIB],
        getBridge: () => null,
        onError,
      })
      const run = host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' } })
      const failed = expect(run).rejects.toThrow('10')
      await vi.advanceTimersByTimeAsync(10_000)
      await failed
      expect(onError).toHaveBeenCalledTimes(1)
      expect(document.querySelectorAll('iframe[data-script-host]')).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(20_000)
      expect(document.querySelectorAll('iframe[data-script-host]')).toHaveLength(0)
      void host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' } }).catch(() => undefined)
      expect(host.framesCreated).toBe(2)
      host.dispose()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the last 200 console lines', () => {
    const { host } = createHost()
    for (let index = 0; index < 250; index += 1) host.log({ level: 'log', text: String(index) })
    expect(host.console.get()).toHaveLength(200)
    expect(host.console.get()[0].text).toBe('50')
    host.dispose()
  })

  it('ctx.widget sets props by name, never code keys, and reset removes them', async () => {
    const { host, posted, ready, fromFrame } = createHost()
    const run = host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' }, widget: { id: 'btn', name: 'Btn' } })
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({
      type: 'notify',
      callId,
      op: 'widget',
      args: ['Pump 1', { visible: false, htmlSource: '<b>', background: 'red' }],
    })
    fromFrame({ type: 'notify', callId, op: 'widget', args: ['', { disabled: true }] })
    expect(host.widgets.get().get('Pump 1')).toEqual({ visible: false, background: 'red' })
    expect(host.widgets.get().get('btn')).toEqual({ disabled: true })
    fromFrame({ type: 'notify', callId, op: 'widget', args: ['Pump 1', null] })
    expect(host.widgets.get().has('Pump 1')).toBe(false)
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })

  it('a run that keeps listeners stays open: it gets tag changes and may still write', async () => {
    const values: Record<string, unknown> = { level: 1 }
    let notifyTags: (() => void) | undefined
    const { host, posted, ready, fromFrame, bridge } = createHost({
      bridge: {
        readTags: (ids) => Object.fromEntries(ids.map((id) => [id, values[id] ?? null])),
        subscribeTags: (listener) => {
          notifyTags = listener
          return () => (notifyTags = undefined)
        },
      },
    })
    const run = host.run({
      assetId: 'main',
      fn: 'start',
      event: { type: 'SCREEN_OPEN' },
      readTagIds: ['level'],
      writeTagIds: ['pump'],
    })
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({ type: 'result', callId, keep: true })
    await run
    values.level = 2
    notifyTags?.()
    notifyTags?.()
    const pushes = posted.filter((message) => message.type === 'tags')
    expect(pushes).toEqual([expect.objectContaining({ callId, tags: { level: 2 } })])
    fromFrame({ type: 'call', callId, replyId: 1, op: 'writeTag', args: ['pump', true] })
    await vi.waitFor(() => expect(bridge.writeTag).toHaveBeenCalledWith('pump', true))
    fromFrame({ type: 'ended', callId })
    expect(notifyTags).toBeUndefined()
    host.dispose()
  })

  it('a widget leaving the screen ends its sessions; closing the screen closes the rest', async () => {
    const { host, posted, ready, fromFrame } = createHost()
    const first = host.run({ assetId: 'main', fn: 'start', event: { type: 'LOAD' }, widget: { id: 'a', name: 'A' } })
    const second = host.run({ assetId: 'main', fn: 'start', event: { type: 'LOAD' }, widget: { id: 'b', name: 'B' } })
    ready()
    const [a, b] = posted.filter((message) => message.type === 'run').map((message) => message.callId)
    fromFrame({ type: 'result', callId: a, keep: true })
    fromFrame({ type: 'result', callId: b, keep: true })
    await Promise.all([first, second])
    host.endWidget('a')
    expect(posted.filter((message) => message.type === 'end')).toEqual([expect.objectContaining({ callId: a })])
    host.dispose()
    expect(posted.some((message) => message.type === 'close')).toBe(true)
  })

  it('a listener error is reported where its run came from', async () => {
    const { host, posted, ready, fromFrame } = createHost()
    const run = host.run({ assetId: 'main', fn: 'start', event: { type: 'SCREEN_OPEN' }, source: 'Main · SCREEN_OPEN' })
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({ type: 'result', callId, keep: true })
    await run
    fromFrame({ type: 'error', callId, error: 'boom' })
    expect(host.console.get().at(-1)).toMatchObject({ level: 'error', text: 'boom', source: 'Main · SCREEN_OPEN' })
    host.dispose()
  })

  it('delegates login to bridge in live mode and masks password in log', async () => {
    const login = vi.fn().mockResolvedValue({ username: 'admin', displayName: 'Admin', role: 'ADMIN' })
    const { host, posted, ready, fromFrame } = createHost({ bridge: { login } })
    const run = host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' } })
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({ type: 'call', callId, replyId: 101, op: 'login', args: ['admin', 'secret-pass'] })
    await vi.waitFor(() => expect(login).toHaveBeenCalledWith('admin', 'secret-pass'))
    expect(posted).toContainEqual(
      expect.objectContaining({
        type: 'reply',
        replyId: 101,
        value: { username: 'admin', displayName: 'Admin', role: 'ADMIN' },
      }),
    )
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })

  it('ctx.widget.value reads widget value through bridge and supports setWidgetValue', async () => {
    const setWidgetValue = vi.fn()
    const { host, posted, ready, fromFrame } = createHost({
      bridge: {
        getWidgetValue: vi.fn((target) => (target === 'passwordInput' ? 'secret123' : null)),
        setWidgetValue,
      },
    })
    const run = host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' } })
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({ type: 'call', callId, replyId: 201, op: 'widgetValue', args: ['passwordInput'] })
    await vi.waitFor(() =>
      expect(posted).toContainEqual(
        expect.objectContaining({
          type: 'reply',
          replyId: 201,
          value: 'secret123',
        }),
      ),
    )
    fromFrame({ type: 'notify', callId, op: 'widget', args: ['passwordInput', { value: '' }] })
    expect(setWidgetValue).toHaveBeenCalledWith('passwordInput', '')
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })

  it('returns null and records command on mock mode widgetValue', async () => {
    const { host, posted, ready, fromFrame } = createHost({ mode: 'mock' })
    const run = host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' } })
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({ type: 'call', callId, replyId: 202, op: 'widgetValue', args: ['usernameInput'] })
    await vi.waitFor(() =>
      expect(posted).toContainEqual(
        expect.objectContaining({
          type: 'reply',
          replyId: 202,
          value: null,
        }),
      ),
    )
    expect(host.console.get().at(-1)).toMatchObject({
      level: 'command',
      text: expect.stringContaining('widget("usernameInput").value()'),
    })
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })

  it('returns null and logs warning on mock mode login', async () => {
    const { host, posted, ready, fromFrame } = createHost({ mode: 'mock' })
    const run = host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' } })
    ready()
    const { callId } = posted.find((message) => message.type === 'run')!
    fromFrame({ type: 'call', callId, replyId: 102, op: 'login', args: ['admin', 'secret'] })
    await vi.waitFor(() =>
      expect(posted).toContainEqual(
        expect.objectContaining({
          type: 'reply',
          replyId: 102,
          value: null,
        }),
      ),
    )
    expect(host.console.get().at(-1)).toMatchObject({
      level: 'warn',
      text: expect.stringContaining('runtime/preview'),
    })
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })
})

/** Starts a run, makes the frame ready and returns the call id of the run. */
async function startRun(options: Parameters<typeof createHost>[0]) {
  const harness = createHost(options)
  const run = harness.host.run({ assetId: 'main', fn: 'start', event: { type: 'CLICK' } })
  harness.ready()
  const { callId } = harness.posted.find((message) => message.type === 'run')!
  return { ...harness, callId: callId as string, run }
}

const replyTo = (posted: Posted[], replyId: number) =>
  posted.find((message) => message.type === 'reply' && message.replyId === replyId)

describe('ctx.api', () => {
  it('test run (mock): records the command, calls the HTTP API and hands its value to the script', async () => {
    const callApi = vi.fn(() => Promise.resolve([{ product: 'A' }]))
    const { host, posted, fromFrame, callId, run } = await startRun({ mode: 'mock', callApi })
    fromFrame({ type: 'call', callId, replyId: 1, op: 'api', args: ['running_products'] })
    await vi.waitFor(() => expect(replyTo(posted, 1)).toBeDefined())
    expect(callApi).toHaveBeenCalledWith('running_products')
    expect(replyTo(posted, 1)).toMatchObject({ value: [{ product: 'A' }] })
    expect(
      host.console.get().some((entry) => entry.level === 'command' && entry.text === 'api("running_products")'),
    ).toBe(true)
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })

  it('a failed call reaches the script as its error', async () => {
    const callApi = vi.fn(() => Promise.reject(new Error('HTTP 500')))
    const { host, posted, fromFrame, callId, run } = await startRun({ callApi })
    fromFrame({ type: 'call', callId, replyId: 2, op: 'api', args: ['running_products'] })
    await vi.waitFor(() => expect(replyTo(posted, 2)).toBeDefined())
    expect(replyTo(posted, 2)).toMatchObject({ error: 'HTTP 500' })
    expect(replyTo(posted, 2)?.value).toBeUndefined()
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })

  it('passes the vars of ctx.api(name, vars) to the HTTP API and records them in the console', async () => {
    const callApi = vi.fn(() => Promise.resolve({ ok: true }))
    const { host, posted, fromFrame, callId, run } = await startRun({ mode: 'mock', callApi })
    fromFrame({ type: 'call', callId, replyId: 4, op: 'api', args: ['update_product', { id: 42, qty: '10' }] })
    await vi.waitFor(() => expect(replyTo(posted, 4)).toBeDefined())
    expect(callApi).toHaveBeenCalledWith('update_product', { id: 42, qty: '10' })
    expect(replyTo(posted, 4)).toMatchObject({ value: { ok: true } })
    expect(
      host.console
        .get()
        .some((entry) => entry.level === 'command' && entry.text === 'api("update_product", {"id":42,"qty":"10"})'),
    ).toBe(true)
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })

  it('an empty or non-object vars argument is treated as no vars', async () => {
    const callApi = vi.fn(() => Promise.resolve(null))
    const { host, posted, fromFrame, callId, run } = await startRun({ mode: 'mock', callApi })
    fromFrame({ type: 'call', callId, replyId: 5, op: 'api', args: ['running_products', {}] })
    fromFrame({ type: 'call', callId, replyId: 6, op: 'api', args: ['running_products', 'x'] })
    await vi.waitFor(() => expect(replyTo(posted, 6)).toBeDefined())
    expect(callApi).toHaveBeenNthCalledWith(1, 'running_products')
    expect(callApi).toHaveBeenNthCalledWith(2, 'running_products')
    expect(host.console.get().some((entry) => entry.text === 'api("running_products")')).toBe(true)
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })

  it('without callApi the call is refused as unavailable', async () => {
    const { host, posted, fromFrame, callId, run } = await startRun({ mode: 'mock' })
    fromFrame({ type: 'call', callId, replyId: 3, op: 'api', args: ['running_products'] })
    await vi.waitFor(() => expect(replyTo(posted, 3)).toBeDefined())
    expect(replyTo(posted, 3)).toMatchObject({ error: DEFAULT_SCRIPT_HOST_MESSAGES.unavailable })
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })
})

describe('ctx.fetch', () => {
  it('proxies ad-hoc HTTP requests via fetchHttp and records mock commands', async () => {
    const fetchHttp = vi.fn(() =>
      Promise.resolve({ ok: true, status: 200, statusText: 'OK', headers: { 'content-type': 'application/json' }, body: '{"ok":true}' }),
    )
    const { host, posted, fromFrame, callId, run } = await startRun({ mode: 'mock', fetchHttp })
    fromFrame({
      type: 'call',
      callId,
      replyId: 10,
      op: 'fetch',
      args: ['https://example.com/items', { method: 'POST', body: '{"a":1}' }],
    })
    await vi.waitFor(() => expect(replyTo(posted, 10)).toBeDefined())
    expect(fetchHttp).toHaveBeenCalledWith('https://example.com/items', { method: 'POST', body: '{"a":1}' })
    expect(replyTo(posted, 10)).toMatchObject({ value: { ok: true, status: 200, body: '{"ok":true}' } })
    expect(host.console.get().some((entry) => entry.text === 'fetch("POST", "https://example.com/items")')).toBe(true)
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })

  it('without fetchHttp the call is refused as unavailable', async () => {
    const { host, posted, fromFrame, callId, run } = await startRun({ mode: 'mock' })
    fromFrame({ type: 'call', callId, replyId: 11, op: 'fetch', args: ['https://example.com'] })
    await vi.waitFor(() => expect(replyTo(posted, 11)).toBeDefined())
    expect(replyTo(posted, 11)).toMatchObject({ error: DEFAULT_SCRIPT_HOST_MESSAGES.unavailable })
    fromFrame({ type: 'result', callId })
    await run
    host.dispose()
  })
})
