import { SidebarPanelTitle } from '@/common/components/ui/sidebar-panel'
import { useState } from 'react'
import { BellRing, CheckCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button, buttonVariants } from '@/common/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { PRIORITY_COLORS } from '@/features/monitoring/constants/alarm-colors.constants'
import {
  MonitoringSourceContext,
  PREVIEW_MONITORING_SOURCE,
  useAcknowledgeAlarms,
  useAlarmEvents,
} from '@/features/monitoring/hooks/useMonitoring'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'

/** Alarms of the project from the alarm engine: active ones (acknowledge) and the history. */
export function ProjectAlarmsTab({
  projectId,
  canAcknowledge = false,
}: {
  projectId?: string
  canAcknowledge?: boolean
}) {
  return (
    <MonitoringSourceContext.Provider value={PREVIEW_MONITORING_SOURCE}>
      <AlarmsPanel projectId={projectId} canAcknowledge={canAcknowledge} />
    </MonitoringSourceContext.Provider>
  )
}

/** Tinted badge in the alarm's priority colour (hex + alpha suffix). */
function priorityBadgeStyle(priority: number) {
  const color = PRIORITY_COLORS[priority] ?? PRIORITY_COLORS[2]
  return { color, borderColor: `${color}40`, backgroundColor: `${color}1a` }
}

const VIEWS = ['active', 'history'] as const
type AlarmView = (typeof VIEWS)[number]

const isAlarmView = (value: string): value is AlarmView => (VIEWS as readonly string[]).includes(value)

function AlarmsPanel({ projectId, canAcknowledge }: { projectId?: string; canAcknowledge: boolean }) {
  const { t } = useTranslation()
  const [view, setView] = useState<AlarmView>('active')
  const query = useAlarmEvents(
    projectId,
    { view, limit: view === 'active' ? 500 : 300 },
    view === 'active' ? 3000 : 15000,
  )
  const ack = useAcknowledgeAlarms(projectId)
  const rows = query.data ?? []
  const unacked = rows.filter((row) => !row.ackedAt).length
  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex items-center gap-2">
          <SidebarPanelTitle>{t('designer.alarmsTab.title')}</SidebarPanelTitle>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={!canAcknowledge || unacked === 0 || ack.isPending}
          className="h-7 gap-1 px-2 text-2xs"
          onClick={() => ack.mutate(undefined)}
        >
          <CheckCheck size={12} aria-hidden="true" />
          {t('designer.alarmsTab.acknowledgeAll')}
        </Button>
      </div>
      <Tabs value={view} onValueChange={(next) => isAlarmView(next) && setView(next)} className="min-h-0 flex-1">
        <TabsList className="gap-1 border-b border-border px-3 py-1.5">
          {VIEWS.map((item) => (
            <TabsTrigger
              key={item}
              value={item}
              className={buttonVariants({ size: 'xs', variant: view === item ? 'secondary' : 'ghost' })}
            >
              {t(`designer.alarmsTab.views.${item}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* Both views share one list; the panel follows the selected tab. */}
        <TabsContent value={view} className="min-h-0 flex-1 overflow-y-auto p-2 text-xs">
          {query.error ? (
            <p role="alert" className="p-3 text-destructive">
              {getErrorMessage(query.error, t('widgets.serverAlarms.loadError'))}
            </p>
          ) : rows.length === 0 ? (
            <div className="grid h-full place-items-center p-6 text-center text-muted-foreground">
              <div>
                <BellRing className="mx-auto mb-2" size={22} aria-hidden="true" />
                <p>{query.isLoading ? t('designer.alarmsTab.loading') : t('widgets.serverAlarms.empty')}</p>
              </div>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={cn('rounded-md border border-border p-2', row.state === 'ACTIVE' && 'border-l-4')}
                  style={row.state === 'ACTIVE' ? { borderLeftColor: PRIORITY_COLORS[row.priority] } : undefined}
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="shrink-0" style={priorityBadgeStyle(row.priority)}>
                      {t(`widgets.serverAlarms.priorities.${row.priority}`)}
                    </Badge>
                    <span className="min-w-0 flex-1 truncate font-medium">{row.message}</span>
                    {canAcknowledge && !row.ackedAt && (
                      <Button
                        size="xs"
                        variant="outline"
                        className="h-6 px-2 text-3xs"
                        onClick={() => ack.mutate([row.id])}
                      >
                        {t('widgets.serverAlarms.ack')}
                      </Button>
                    )}
                  </div>
                  <p className="mt-1 text-2xs text-muted-foreground">
                    <span className="font-mono">{row.tagName}</span> · {new Date(row.raisedAt).toLocaleString()} ·{' '}
                    {t(`widgets.serverAlarms.states.${row.state}`)}
                    {row.ackedAt && ` · ${row.ackedBy ?? ''}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
