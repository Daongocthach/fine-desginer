import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import fixture from './event-actions.fixtures.json'
import { createEventQueue, runActionChain } from './action-chain.utils'
import {
  ACTION_TYPES,
  actionsForEvent,
  DEFAULT_REPEAT_INTERVAL_MS,
  DESIGNER_WIDGET_EVENTS,
  eventOptionsOf,
  isValidKeyName,
  KEY_NAMES,
  actionKeyName,
  WIDGET_EVENTS,
  MAX_REPEAT_INTERVAL_MS,
  MIN_REPEAT_INTERVAL_MS,
  repeatIntervalMs,
  SCREEN_EVENTS,
  migrateLegacyScript,
  normalizeActionType,
  normalizeEventName,
  scriptTagIds,
  withMigratedScript,
} from './event-actions.utils'
import type { DesignerWidget, WidgetAction } from '../types'

const SERVER_FIXTURE = resolve(__dirname, '../../../../../designer-server/src/hmi-core/script-actions.fixtures.json')

describe('migrateLegacyScript (shared fixture)', () => {
  it.each(fixture.widgets.map((item) => [item.name, item] as const))('%s', (_name, item) => {
    const result = migrateLegacyScript(item.widget as { type: string; config: Record<string, unknown> })
    expect(result.config).toEqual(item.expected.config)
    expect(result.added).toEqual(item.expected.added)
  })

  it.skipIf(!existsSync(SERVER_FIXTURE))('fixture is identical to the server copy', () => {
    expect(JSON.parse(readFileSync(SERVER_FIXTURE, 'utf8'))).toEqual(fixture)
  })

  it('migrates a widget once (old snapshots run through the new engine)', () => {
    const widget = {
      id: 'w',
      type: 'BUTTON',
      config: { scriptAssetId: 'a', scriptFunction: 'main', scriptEvent: 'onClick' },
      actions: [],
    } as unknown as DesignerWidget
    const migrated = withMigratedScript(widget)
    expect(migrated.config).toEqual({})
    expect(actionsForEvent(migrated.actions, 'CLICK')).toHaveLength(1)
    expect(withMigratedScript(migrated)).toBe(migrated)
  })
})

describe('names and script tags', () => {
  it('normalizes aliases like the server', () => {
    expect(['click', 'onLoad', 'value-change'].map(normalizeEventName)).toEqual(['CLICK', 'LOAD', 'VALUE_CHANGE'])
    expect(['navigate', 'writeTag', 'run_script'].map(normalizeActionType)).toEqual([
      'NAVIGATE_SCREEN',
      'WRITE_TAG',
      'RUN_SCRIPT',
    ])
  })

  it('lists the tags scripts declare', () => {
    expect(
      scriptTagIds([
        {
          event: 'CLICK',
          action: 'RUN_SCRIPT',
          config: { assetId: 'a', function: 'f', readTagIds: ['t1'], writeTagIds: ['t2'] },
        },
        { event: 'CLICK', action: 'WRITE_TAG', target: 't3' },
      ]),
    ).toEqual(['t1', 't2'])
  })
})

describe('runActionChain', () => {
  const write: WidgetAction = { event: 'CLICK', action: 'WRITE_TAG', target: 't', sortOrder: 0 }
  const navigate: WidgetAction = { event: 'CLICK', action: 'NAVIGATE_SCREEN', target: 's', sortOrder: 1 }

  it('runs CLICK [WRITE_TAG, NAVIGATE] in order: the write finishes before navigating', async () => {
    const log: string[] = []
    const result = await runActionChain([navigate, write], async (action) => {
      log.push(`start ${action.action}`)
      await new Promise((resolve) => setTimeout(resolve, action.action === 'WRITE_TAG' ? 20 : 0))
      log.push(`end ${action.action}`)
    })
    expect(result).toEqual({ status: 'done' })
    expect(log).toEqual(['start WRITE_TAG', 'end WRITE_TAG', 'start NAVIGATE_SCREEN', 'end NAVIGATE_SCREEN'])
  })

  it('stops when an action fails or is cancelled', async () => {
    const navigateSpy = vi.fn()
    const failed = await runActionChain([write, navigate], (action) => {
      if (action.action === 'WRITE_TAG') throw new Error('PLC offline')
      navigateSpy()
    })
    expect(failed).toMatchObject({ status: 'failed', index: 0 })
    const cancelled = await runActionChain([write, navigate], (action) =>
      action.action === 'WRITE_TAG' ? false : navigateSpy(),
    )
    expect(cancelled).toEqual({ status: 'cancelled', index: 0 })
    expect(navigateSpy).not.toHaveBeenCalled()
  })
})

describe('createEventQueue', () => {
  afterEach(() => vi.useRealTimers())

  it('5 quick clicks on a script that takes 1 s run it exactly twice', async () => {
    vi.useFakeTimers()
    const queue = createEventQueue()
    let runs = 0
    const script = () =>
      new Promise<void>((resolve) => {
        runs += 1
        setTimeout(resolve, 1000)
      })
    for (let click = 0; click < 5; click += 1) queue.enqueue('w:CLICK', script)
    await vi.advanceTimersByTimeAsync(5000)
    expect(runs).toBe(2)
    expect(queue.busy('w:CLICK')).toBe(false)
  })
})

describe('SCADA events and actions', () => {
  it.each(Object.entries(fixture.eventNames))('event %s → %s (shared fixture)', (name, expected) => {
    expect(normalizeEventName(name)).toBe(expected)
  })

  it.each(Object.entries(fixture.actionNames))('action %s → %s (shared fixture)', (name, expected) => {
    expect(normalizeActionType(name)).toBe(expected)
  })

  it('offers the press events on widgets, connection/alarm events on screens and the new actions', () => {
    expect(DESIGNER_WIDGET_EVENTS).toEqual(expect.arrayContaining(['PRESS', 'RELEASE', 'WHILE_PRESSED']))
    expect(SCREEN_EVENTS).toEqual(
      expect.arrayContaining(['CONNECTION_LOST', 'CONNECTION_RESTORED', 'ALARM_RAISED', 'ALARM_CLEARED']),
    )
    expect(ACTION_TYPES).toEqual(expect.arrayContaining(['ACK_ALARMS', 'NOTIFY', 'SET_LANGUAGE']))
    expect(['ACKNOWLEDGEALARMS', 'TOAST', 'SETLOCALE'].map(normalizeActionType)).toEqual([
      'ACK_ALARMS',
      'NOTIFY',
      'SET_LANGUAGE',
    ])
  })

  it('clamps the WHILE_PRESSED interval to 100..10000 ms (default 250)', () => {
    expect([MIN_REPEAT_INTERVAL_MS, MAX_REPEAT_INTERVAL_MS, DEFAULT_REPEAT_INTERVAL_MS]).toEqual([100, 10000, 250])
    expect(repeatIntervalMs(undefined)).toBe(250)
    expect(repeatIntervalMs(10)).toBe(100)
    expect(repeatIntervalMs(60000)).toBe(10000)
    expect(repeatIntervalMs(500)).toBe(500)
  })

  it('reads the alarm filter and interval from the first action', () => {
    const options = eventOptionsOf([
      { event: 'ALARM_RAISED', action: 'NOTIFY', config: { alarmIds: ['a1', 3], intervalMs: 400 } },
    ])
    expect(options.alarmIds).toEqual(['a1'])
    expect(options.intervalMs).toBe(400)
  })
})

describe('KEY event', () => {
  it('is a widget event the designer offers', () => {
    expect(WIDGET_EVENTS).toContain('KEY')
    expect(DESIGNER_WIDGET_EVENTS).toContain('KEY')
    expect(normalizeEventName('key')).toBe('KEY')
  })

  it('accepts the key names and F1..F12', () => {
    expect(KEY_NAMES).toEqual(expect.arrayContaining(['Enter', 'Escape', 'Tab', 'Delete', 'Backspace', 'F1', 'F12']))
    expect(KEY_NAMES).toHaveLength(17)
    for (const name of KEY_NAMES) expect(isValidKeyName(name)).toBe(true)
  })

  it('accepts a single printable character and rejects anything else', () => {
    expect(isValidKeyName('a')).toBe(true)
    expect(isValidKeyName('7')).toBe(true)
    expect(isValidKeyName(' ')).toBe(true)
    expect(isValidKeyName('')).toBe(false)
    expect(isValidKeyName('ab')).toBe(false)
    expect(isValidKeyName('enter')).toBe(false)
    expect(isValidKeyName('F13')).toBe(false)
    expect(isValidKeyName('\n')).toBe(false)
    expect(isValidKeyName(undefined)).toBe(false)
  })

  it('reads config.key of an action', () => {
    expect(actionKeyName({ event: 'KEY', action: 'NOTIFY', config: { key: 'F2' } } as never)).toBe('F2')
    expect(actionKeyName({ event: 'KEY', action: 'NOTIFY', config: {} } as never)).toBeUndefined()
  })
})
