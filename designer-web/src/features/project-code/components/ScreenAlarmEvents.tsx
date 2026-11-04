import { useEffect, useRef } from 'react'
import { useAlarmEvents } from '@/features/monitoring/hooks/useMonitoring'
import type { AlarmEvent } from '@/features/monitoring/types/monitoring.types'
import type { WidgetAction } from '@/features/widgets/types'
import { eventOptionsOf } from '@/features/widgets/utils/event-actions.utils'
import { activeAlarmsById, alarmEventData, diffActiveAlarms } from '../utils/alarm-events.utils'
import type { HandlerRun } from './HandlerEventRunner'

const ACTIVE_QUERY = { view: 'active' } as const

/**
 * ALARM_RAISED / ALARM_CLEARED of a screen: diffs the active alarm list on every
 * poll (the first snapshot is not a change). `config.alarmIds` of a chain limits
 * it to those alarms; each alarm runs in its own queue.
 */
export function ScreenAlarmEvents({
  projectId,
  raised,
  cleared,
  run,
}: {
  projectId?: string
  raised: readonly WidgetAction[]
  cleared: readonly WidgetAction[]
  run: HandlerRun
}) {
  const query = useAlarmEvents(projectId, ACTIVE_QUERY)
  const latest = useRef({ raised, cleared, run })
  useEffect(() => {
    latest.current = { raised, cleared, run }
  })
  const previous = useRef<Map<string, AlarmEvent> | null>(null)
  const data = query.data
  useEffect(() => {
    if (!data) return
    const active = activeAlarmsById(data)
    const before = previous.current
    previous.current = active
    if (!before) return
    const changes = diffActiveAlarms(before, active)
    const { raised: raisedChain, cleared: clearedChain, run: runChain } = latest.current
    const fire = (event: 'ALARM_RAISED' | 'ALARM_CLEARED', chain: readonly WidgetAction[], alarms: AlarmEvent[]) => {
      const filter = eventOptionsOf(chain).alarmIds
      for (const alarm of alarms)
        if (!filter?.length || filter.includes(alarm.alarmId))
          runChain(event, chain, alarmEventData(alarm), `${event}:${alarm.alarmId}`)
    }
    fire('ALARM_RAISED', raisedChain, changes.raised)
    fire('ALARM_CLEARED', clearedChain, changes.cleared)
  }, [data])
  return null
}
