import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCheck } from 'lucide-react'
import type { WidgetComponentProps } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import { useAcknowledgeAlarms, useAlarmEvents, useMonitoringSource } from '../hooks/useMonitoring'
import type { AlarmEvent } from '../types/monitoring.types'
import { PRIORITY_COLORS } from '../constants/alarm-colors.constants'
import { Button } from '@/common/components/ui/button'

function time(iso: string | null) {
  if (!iso) return ''
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour12: false })
}

function shownValue(value: unknown) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2)
  return typeof value === 'string' ? value : JSON.stringify(value)
}

/**
 * ALARM_LIST with `source: 'server'`: the project's alarm events from the
 * alarm engine. Unacknowledged alarms blink; operators who may write
 * acknowledge one alarm or all of them. The design canvas shows samples.
 */
export function ServerAlarmList({ widget, projectId, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const view = config.alarmView === 'history' ? 'history' : 'active'
  const maxRows = typeof config.maxRows === 'number' && config.maxRows > 0 ? Math.min(1000, config.maxRows) : 200
  const source = useMonitoringSource()
  const query = useAlarmEvents(projectId, { view, limit: maxRows })
  const ack = useAcknowledgeAlarms(projectId)
  const live = Boolean(source.alarms)
  const canAck = Boolean(runtime && source.acknowledge) && config.allowAck !== false
  const blink = config.blinkUnacked !== false
  // Sample times are taken once, so re-renders show the same rows.
  const [now] = useState(() => Date.now())

  const sample: AlarmEvent[] = [
    {
      id: 's1',
      alarmId: 's1',
      tagId: '',
      tagName: 'P101_Pressure',
      priority: 1,
      message: t('widgets.serverAlarms.sampleHigh'),
      value: 9.2,
      raisedAt: new Date(now - 60_000).toISOString(),
      clearedAt: null,
      ackedAt: null,
      ackedBy: null,
      state: 'ACTIVE',
    },
    {
      id: 's2',
      alarmId: 's2',
      tagId: '',
      tagName: 'T201_Level',
      priority: 3,
      message: t('widgets.serverAlarms.sampleLow'),
      value: 12,
      raisedAt: new Date(now - 600_000).toISOString(),
      clearedAt: new Date(now - 300_000).toISOString(),
      ackedAt: null,
      ackedBy: null,
      state: 'CLEARED_UNACKED',
    },
  ]
  const rows = live ? (query.data ?? []) : sample
  const unacked = rows.filter((row) => !row.ackedAt).length
  const fontSize = typeof config.fontSize === 'number' ? config.fontSize : 12

  return (
    <div className="flex h-full w-full flex-col overflow-hidden text-hmi-text" style={{ fontSize }}>
      <div className="flex shrink-0 items-center gap-2 border-b border-hmi-border px-2 py-1">
        <span className="font-semibold">
          {typeof config.title === 'string' && config.title
            ? config.title
            : view === 'history'
              ? t('widgets.serverAlarms.historyTitle')
              : t('widgets.serverAlarms.title')}
        </span>
        <span className="text-hmi-text-muted">{t('widgets.serverAlarms.counts', { count: rows.length, unacked })}</span>
        {canAck && unacked > 0 && (
          <Button
            type="button"
            variant="ghost"
            className="ml-auto h-auto gap-1 rounded border border-hmi-border px-2 py-0.5 text-[length:inherit] font-normal text-inherit hover:bg-hmi-surface hover:text-inherit active:scale-100"
            disabled={ack.isPending}
            onClick={() => ack.mutate(undefined)}
          >
            <CheckCheck size={12} aria-hidden="true" />
            {t('widgets.serverAlarms.ackAll')}
          </Button>
        )}
      </div>
      {live && query.error ? (
        <div role="alert" className="flex flex-1 items-center justify-center p-3 text-hmi-bad">
          {t('widgets.serverAlarms.loadError')}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-3 text-hmi-text-muted">
          {live && query.isLoading ? t('widgets.alarmList.waiting') : t('widgets.serverAlarms.empty')}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 bg-hmi-surface text-left text-hmi-text-muted">
              <tr>
                <th className="px-2 py-1 font-medium">{t('widgets.alarmList.columns.time')}</th>
                <th className="px-2 py-1 font-medium">{t('widgets.serverAlarms.priority')}</th>
                <th className="px-2 py-1 font-medium">{t('widgets.serverAlarms.tag')}</th>
                <th className="px-2 py-1 font-medium">{t('widgets.serverAlarms.message')}</th>
                <th className="px-2 py-1 text-right font-medium">{t('widgets.serverAlarms.value')}</th>
                <th className="px-2 py-1 font-medium">{t('widgets.serverAlarms.state')}</th>
                {canAck && <th className="w-px px-2 py-1" />}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const color = PRIORITY_COLORS[row.priority] ?? PRIORITY_COLORS[2]
                return (
                  <tr
                    key={row.id}
                    data-state={row.state}
                    className={cn(
                      'border-b border-hmi-border-subtle',
                      runtime && blink && row.state === 'ACTIVE' && !row.ackedAt && 'hmi-blink',
                    )}
                    style={row.state === 'ACTIVE' ? { color } : undefined}
                  >
                    <td className="whitespace-nowrap px-2 py-1 font-mono">{time(row.raisedAt)}</td>
                    <td className="px-2 py-1">
                      <span
                        className="inline-block rounded px-1.5 text-[0.85em] font-semibold text-hmi-surface"
                        style={{ backgroundColor: color }}
                      >
                        {t(`widgets.serverAlarms.priorities.${row.priority}`, String(row.priority))}
                      </span>
                    </td>
                    <td className="px-2 py-1 font-mono">{row.tagName ?? ''}</td>
                    <td className="px-2 py-1">{row.message}</td>
                    <td className="px-2 py-1 text-right font-mono">{shownValue(row.value)}</td>
                    <td className="whitespace-nowrap px-2 py-1">
                      {t(`widgets.serverAlarms.states.${row.state}`)}
                      {row.ackedAt && (
                        <span className="text-hmi-text-muted">
                          {' '}
                          · {row.ackedBy ?? ''} {time(row.ackedAt)}
                        </span>
                      )}
                    </td>
                    {canAck && (
                      <td className="px-2 py-1">
                        {!row.ackedAt && (
                          <Button
                            type="button"
                            variant="ghost"
                            className="h-auto rounded border border-hmi-border px-2 py-0.5 text-[length:inherit] font-normal text-hmi-text hover:bg-hmi-surface hover:text-hmi-text active:scale-100"
                            disabled={ack.isPending}
                            onClick={() => ack.mutate([row.id])}
                          >
                            {t('widgets.serverAlarms.ack')}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
