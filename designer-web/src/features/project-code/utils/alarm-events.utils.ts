import type { AlarmEvent } from '@/features/monitoring/types/monitoring.types'
import type { ActionEventData } from '@/features/widgets/utils/execute-action.utils'

/** Active alarms by alarm id (the alarm definition; one active event per alarm). */
export function activeAlarmsById(events: readonly AlarmEvent[] | undefined): Map<string, AlarmEvent> {
  const active = new Map<string, AlarmEvent>()
  for (const event of events ?? []) if (event.state === 'ACTIVE') active.set(event.alarmId, event)
  return active
}

/** Alarms that became active (`raised`) and that are no longer active (`cleared`) between two snapshots. */
export function diffActiveAlarms(before: Map<string, AlarmEvent>, after: Map<string, AlarmEvent>) {
  return {
    raised: [...after.values()].filter((event) => !before.has(event.alarmId)),
    cleared: [...before.values()].filter((event) => !after.has(event.alarmId)),
  }
}

/** Event data of an alarm event (what `ctx.event` of a script sees). */
export function alarmEventData(event: AlarmEvent): ActionEventData {
  return {
    alarmId: event.alarmId,
    alarmEventId: event.id,
    alarmName: event.message,
    severity: event.priority,
    tagId: event.tagId,
    value: event.value,
  }
}
