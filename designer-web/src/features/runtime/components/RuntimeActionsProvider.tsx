import { useMemo, useRef, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from '@/common/components/ui/sonner'
import { useMonitoringSource } from '@/features/monitoring/hooks/useMonitoring'
import type { ProjectLanguage } from '@/features/projects/types'
import { LiveDataStaleProvider } from '@/features/widgets/hooks/useLiveDataStale'
import { Model3DRegistryContext } from '@/features/widgets/hooks/useModel3DRegistry'
import { RuntimeActionsContext, type RuntimeActions } from '@/features/widgets/hooks/useRuntimeActions'
import { Model3DRuntimeRegistry } from '@/features/widgets/utils/model-3d-runtime-registry'
import { getErrorMessage } from '@/services/api'

/**
 * Live-data state and the SCADA actions (ACK_ALARMS, NOTIFY, SET_LANGUAGE) of
 * a running screen, for the runtime and the designer preview.
 */
export function RuntimeActionsProvider({
  projectId,
  stale,
  languages,
  onSetLanguage,
  children,
}: {
  projectId?: string
  /** Live data is stale (drives CONNECTION_LOST / CONNECTION_RESTORED). */
  stale: boolean
  /** Languages SET_LANGUAGE may switch to. */
  languages: readonly ProjectLanguage[]
  /** Switches the language like `?lang=` (the screen stays). */
  onSetLanguage: (locale: string) => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const source = useMonitoringSource()
  const queryClient = useQueryClient()
  const [model3DRegistry] = useState(() => new Model3DRuntimeRegistry())
  const latest = useRef({ projectId, source, languages, onSetLanguage, t })
  useEffect(() => {
    latest.current = { projectId, source, languages, onSetLanguage, t }
  })
  const actions = useMemo<RuntimeActions>(
    () => ({
      onAcknowledgeAlarms: async (alarmIds) => {
        const { projectId: id, source: current, t: translate } = latest.current
        if (!id || !current.acknowledge) return
        try {
          // The server acknowledges alarm events: the chosen alarms' unacknowledged events.
          let eventIds: string[] | undefined
          if (alarmIds?.length) {
            const events = current.alarms ? await current.alarms(id, { view: 'active' }) : []
            eventIds = events
              .filter((event) => !event.ackedAt && (alarmIds.includes(event.alarmId) || alarmIds.includes(event.id)))
              .map((event) => event.id)
            if (!eventIds.length) return
          }
          const result = await current.acknowledge(id, eventIds)
          void queryClient.invalidateQueries({ queryKey: ['monitoring', 'alarms'] })
          toast.success(translate('scripts.actions.ackAlarmsDone', { count: result?.acknowledged ?? 0 }))
        } catch (error) {
          toast.error(getErrorMessage(error, translate('scripts.actions.ackAlarmsFailed')))
          return false
        }
      },
      onNotify: (message, tone) => toast[tone](message),
      onSetLanguage: (locale) => {
        const { languages: available, onSetLanguage: change } = latest.current
        // Only a language of the project; anything else is ignored.
        if (available.some((language) => language.locale === locale)) change(locale)
      },
      onFocus3D: (widgetId, command) => model3DRegistry.focus(widgetId, command),
    }),
    [model3DRegistry, queryClient],
  )
  return (
    <Model3DRegistryContext.Provider value={model3DRegistry}>
      <RuntimeActionsContext.Provider value={actions}>
        <LiveDataStaleProvider stale={stale}>{children}</LiveDataStaleProvider>
      </RuntimeActionsContext.Provider>
    </Model3DRegistryContext.Provider>
  )
}
