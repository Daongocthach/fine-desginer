import { describe, expect, it } from 'vitest'
import { eventOptionsOf, isConfirmableEvent, parseEventConfirm } from './event-actions.utils'

describe('event confirmation option', () => {
  it('parses config.confirm only when enabled and trims texts', () => {
    expect(parseEventConfirm(undefined)).toBeUndefined()
    expect(parseEventConfirm({ enabled: false, message: 'x' })).toBeUndefined()
    expect(parseEventConfirm({ enabled: true, message: '  Sure? ', title: ' ', confirmLabel: 'Yes' })).toEqual({
      enabled: true,
      message: 'Sure?',
      title: undefined,
      confirmLabel: 'Yes',
      cancelLabel: undefined,
    })
  })

  it('is read from the first action of the chain and only for confirmable events', () => {
    const chain = [{ event: 'CLICK', action: 'NOTIFY', config: { confirm: { enabled: true, message: 'Go?' } } }]
    expect(eventOptionsOf(chain as never).confirm?.message).toBe('Go?')
    expect(isConfirmableEvent('CLICK')).toBe(true)
    expect(isConfirmableEvent('INPUT_CHANGE')).toBe(true)
    for (const event of ['WHILE_PRESSED', 'TIMER', 'PRESS', 'RELEASE', 'LOAD', 'SCREEN_OPEN'])
      expect(isConfirmableEvent(event)).toBe(false)
  })
})
