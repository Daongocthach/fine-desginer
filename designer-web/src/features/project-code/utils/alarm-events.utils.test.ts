import { describe, expect, it } from 'vitest'
import type { AlarmEvent } from '@/features/monitoring/types/monitoring.types'
import { activeAlarmsById, alarmEventData, diffActiveAlarms } from './alarm-events.utils'

const alarm = (id: string, alarmId: string, state: AlarmEvent['state'] = 'ACTIVE') =>
  ({ id, alarmId, tagId: 't', tagName: null, priority: 1, message: `Alarm ${alarmId}`, value: 1, state }) as AlarmEvent

describe('alarm events', () => {
  it('diffs the active alarms by alarm id', () => {
    const before = activeAlarmsById([alarm('e1', 'a1'), alarm('e2', 'a2')])
    const after = activeAlarmsById([alarm('e2', 'a2'), alarm('e3', 'a3'), alarm('e1', 'a1', 'CLEARED_UNACKED')])
    const changes = diffActiveAlarms(before, after)
    expect(changes.raised.map((event) => event.alarmId)).toEqual(['a3'])
    expect(changes.cleared.map((event) => event.alarmId)).toEqual(['a1'])
  })

  it('passes the alarm id, name and severity to the actions', () => {
    expect(alarmEventData(alarm('e1', 'a1'))).toMatchObject({
      alarmId: 'a1',
      alarmEventId: 'e1',
      alarmName: 'Alarm a1',
      severity: 1,
    })
  })
})
