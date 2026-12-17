import { describe, expect, it, vi } from 'vitest'
import { executeEventAction, ReportedActionError, type ActionContext } from './execute-action.utils'
import type { WidgetAction } from '../types'

const base: ActionContext = { host: null, source: 'test' }
const run = (action: WidgetAction, context: Partial<ActionContext> = {}, data = {}) =>
  executeEventAction(action, action.event ?? 'CLICK', data, { ...base, ...context })

describe('executeEventAction SCADA actions', () => {
  it('acknowledges the chosen alarms, or all without ids', async () => {
    const onAcknowledgeAlarms = vi.fn().mockResolvedValue(undefined)
    await run({ event: 'CLICK', action: 'ACK_ALARMS', config: { alarmIds: ['a1', ''] } }, { onAcknowledgeAlarms })
    await run({ event: 'CLICK', action: 'ackAlarms' }, { onAcknowledgeAlarms })
    expect(onAcknowledgeAlarms.mock.calls).toEqual([[['a1']], [undefined]])
  })

  it('stops the chain when acknowledging failed', async () => {
    const onAcknowledgeAlarms = vi.fn().mockResolvedValue(false)
    await expect(run({ event: 'CLICK', action: 'ACK_ALARMS' }, { onAcknowledgeAlarms })).rejects.toBeInstanceOf(
      ReportedActionError,
    )
  })

  it('shows a notification with its tone (info by default, at most 500 characters)', async () => {
    const onNotify = vi.fn()
    await run(
      { event: 'CLICK', action: 'NOTIFY', config: { message: ' Pump started ', tone: 'success' } },
      { onNotify },
    )
    await run({ event: 'CLICK', action: 'toast', config: { message: 'x'.repeat(600), tone: 'loud' } }, { onNotify })
    await run({ event: 'CLICK', action: 'NOTIFY', config: { message: '  ' } }, { onNotify })
    expect(onNotify).toHaveBeenCalledTimes(2)
    expect(onNotify).toHaveBeenNthCalledWith(1, 'Pump started', 'success')
    expect(onNotify).toHaveBeenNthCalledWith(2, 'x'.repeat(500), 'info')
  })

  it('switches the runtime language', async () => {
    const onSetLanguage = vi.fn()
    await run({ event: 'CLICK', action: 'SET_LANGUAGE', config: { locale: 'vi' } }, { onSetLanguage })
    await run({ event: 'CLICK', action: 'setLocale', config: {} }, { onSetLanguage })
    expect(onSetLanguage.mock.calls).toEqual([['vi']])
  })

  it('does nothing without a runtime (design canvas, thumbnails)', async () => {
    for (const action of ['ACK_ALARMS', 'NOTIFY', 'SET_LANGUAGE'])
      await expect(run({ event: 'CLICK', action, config: { message: 'm', locale: 'vi' } })).resolves.toBeUndefined()
  })

  it('writes a bit of the current value', async () => {
    const onWriteTag = vi.fn().mockResolvedValue(true)
    await run(
      { event: 'PRESS', action: 'WRITE_TAG', target: 't', config: { mode: 'bit-set', bit: 4 } },
      { onWriteTag, values: { t: { value: 1 } } as unknown as ActionContext['values'] },
    )
    expect(onWriteTag).toHaveBeenCalledWith('t', 17)
  })

  it('runs FOCUS_3D for part keys, node names and home view (including PART_CLICK precedence)', async () => {
    const onFocus3D = vi.fn()
    await run(
      { event: 'CLICK', action: 'FOCUS_3D', target: 'model-1', config: { partKey: 'CNC46' } },
      { onFocus3D },
    )
    await run(
      { event: 'CLICK', action: 'focus3d', target: 'model-1', config: { view: 'home', duration: 400 } },
      { onFocus3D },
    )
    await run(
      { event: 'PART_CLICK', action: 'FOCUS_3D', target: 'model-1', config: { partKey: '0/1', view: 'home' } },
      { onFocus3D },
    )
    // Missing target or partKey/view is ignored safely
    await run({ event: 'CLICK', action: 'FOCUS_3D', config: { partKey: 'CNC46' } }, { onFocus3D })
    await run({ event: 'CLICK', action: 'FOCUS_3D', target: 'model-1', config: {} }, { onFocus3D })
    expect(onFocus3D.mock.calls).toEqual([
      ['model-1', { partKey: 'CNC46', distance: 1, duration: 700 }],
      ['model-1', { view: 'home', duration: 400 }],
      ['model-1', { view: 'home', duration: 700 }],
    ])
  })
})
