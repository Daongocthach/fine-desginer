import { describe, expect, it } from 'vitest'
import { ALARM_STATES, isActiveState } from './widget-values.utils'

describe('isActiveState', () => {
  it.each([true, 1, 5, -1, '1', 'true', 'TRUE', ' on ', 'On', 'running', 'open', 'active', 'yes'])(
    'treats %j as on',
    (value) => {
      expect(isActiveState(value)).toBe(true)
    },
  )

  it.each([
    false,
    0,
    Number.NaN,
    null,
    undefined,
    '',
    '  ',
    '0',
    'false',
    'off',
    'OFF',
    'stopped',
    'closed',
    'inactive',
    'no',
    'standby',
    'normal',
    'whatever',
    {},
  ])('treats %j as off', (value) => {
    expect(isActiveState(value)).toBe(false)
  })

  it('accepts custom active states', () => {
    expect(isActiveState('closed', ['closed'])).toBe(true)
    expect(isActiveState('Closed', ['closed'])).toBe(true)
    expect(isActiveState('open', ['closed'])).toBe(false)
    // Booleans and numbers keep their meaning.
    expect(isActiveState(1, ['closed'])).toBe(true)
  })
})

describe('ALARM_STATES', () => {
  it('lists the alarm words', () => {
    expect(ALARM_STATES).toEqual(['alarm', 'fault', 'trip', 'tripped', 'error'])
  })
})
