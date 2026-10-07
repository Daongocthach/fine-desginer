import { describe, expect, it } from 'vitest'
import { ALARM_STATES, deviceActiveStates, isActiveState } from './widget-values.utils'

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

describe('deviceActiveStates', () => {
  it.each(['open', 'Opened', '1', 'true', 'on'])('a valve is active for %j', (value) => {
    expect(isActiveState(value, deviceActiveStates('VALVE'))).toBe(true)
  })

  it.each(['closed', 'running', 'off', '0'])('a valve is not active for %j', (value) => {
    expect(isActiveState(value, deviceActiveStates('valve'))).toBe(false)
  })

  it.each(['closed', 'ON', '1', 'true'])('a circuit breaker is active for %j', (value) => {
    expect(isActiveState(value, deviceActiveStates('CIRCUIT_BREAKER'))).toBe(true)
  })

  it.each(['open', 'running', 'off', '0'])('a circuit breaker is not active for %j', (value) => {
    expect(isActiveState(value, deviceActiveStates('CIRCUIT_BREAKER'))).toBe(false)
  })

  it('uses the default states for other devices', () => {
    expect(isActiveState('running', deviceActiveStates('MOTOR'))).toBe(true)
    expect(isActiveState('stopped', deviceActiveStates('MOTOR'))).toBe(false)
    expect(isActiveState('closed', deviceActiveStates('PUMP'))).toBe(false)
  })
})

describe('ALARM_STATES', () => {
  it('lists the alarm words', () => {
    expect(ALARM_STATES).toEqual(['alarm', 'fault', 'trip', 'tripped', 'error'])
  })
})
