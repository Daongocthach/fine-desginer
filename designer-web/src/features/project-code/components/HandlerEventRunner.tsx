import type { PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EventHandler } from '@/features/event-handlers/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { TagWriter, WidgetAction } from '@/features/widgets/types'
import { createEventQueue, runActionChain } from '@/features/widgets/utils/action-chain.utils'
import { actionsForEvent, eventOptionsOf, MIN_TIMER_INTERVAL_MS } from '@/features/widgets/utils/event-actions.utils'
import { executeEventAction, type ActionEventData } from '@/features/widgets/utils/execute-action.utils'
import { useLiveDataStale } from '@/features/widgets/hooks/useLiveDataStale'
import { useRuntimeActions } from '@/features/widgets/hooks/useRuntimeActions'
import { useScriptHost } from '../script-host/script-host.context'
import { ScreenAlarmEvents } from './ScreenAlarmEvents'

export interface HandlerCallbacks {
  values?: TagValueSnapshot
  onNavigate?: (screenId: string) => void
  onOpenPopup?: (id: string, tagMap?: PopupTagMap) => void
  onClosePopup?: () => void
  onWriteTag?: TagWriter
}

/** Document visibility; timers pause while the tab is hidden. */
function useDocumentVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden')
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return visible
}

export type HandlerRun = (
  event: string,
  chain: readonly WidgetAction[],
  data?: ActionEventData,
  /** Queue of the run (default: the event); e.g. one per alarm, so simultaneous alarms all run. */
  queueKey?: string,
) => void

function useHandlerExecutor(label: string, callbacks: HandlerCallbacks): HandlerRun {
  const host = useScriptHost()
  const runtimeActions = useRuntimeActions()
  const latest = useRef({ callbacks, host, runtimeActions })
  useEffect(() => {
    latest.current = { callbacks, host, runtimeActions }
  })
  const [queue] = useState(createEventQueue)
  return useMemo(() => {
    const run: HandlerRun = (event, chain, data = {}, queueKey = event) => {
      if (!chain.length) return
      queue.enqueue(queueKey, () =>
        runActionChain(chain, (action) => {
          const { callbacks: current, host: scriptHost, runtimeActions: actions } = latest.current
          return executeEventAction(action, event, data, {
            ...actions,
            values: current.values,
            host: scriptHost,
            onNavigate: current.onNavigate,
            onOpenPopup: current.onOpenPopup,
            onClosePopup: current.onClosePopup,
            onWriteTag: current.onWriteTag,
            source: `${label} · ${event}`,
          })
        }),
      )
    }
    return run
  }, [label, queue])
}

/**
 * Screen events: SCREEN_OPEN when the screen is shown, SCREEN_CLOSE when it
 * is left, TIMER every `intervalMs` while the screen is shown and the tab
 * is visible, CONNECTION_LOST / CONNECTION_RESTORED when the live data goes
 * stale / fresh, ALARM_RAISED / ALARM_CLEARED when alarms change. Runs in the
 * screen's script host.
 */
export function ScreenEventRunner({
  projectId,
  handlers,
  screenName,
  ...callbacks
}: { projectId?: string; handlers: readonly EventHandler[]; screenName: string } & HandlerCallbacks) {
  const run = useHandlerExecutor(screenName, callbacks)
  const open = useMemo(() => actionsForEvent(handlers, 'SCREEN_OPEN'), [handlers])
  const close = useMemo(() => actionsForEvent(handlers, 'SCREEN_CLOSE'), [handlers])
  const timer = useMemo(() => actionsForEvent(handlers, 'TIMER'), [handlers])
  const chainsRef = useRef({ open, close })
  useEffect(() => {
    chainsRef.current = { open, close }
  })
  const visible = useDocumentVisible()
  // Once per shown screen (the runner is keyed by screen); later handler edits do not reopen it.
  useEffect(() => {
    const chains = chainsRef.current
    run('SCREEN_OPEN', chains.open)
    return () => run('SCREEN_CLOSE', chainsRef.current.close)
  }, [run])
  const intervalMs = Math.max(MIN_TIMER_INTERVAL_MS, eventOptionsOf(timer).intervalMs ?? MIN_TIMER_INTERVAL_MS)
  useEffect(() => {
    if (!timer.length || !visible) return
    const id = setInterval(() => run('TIMER', timer), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs, run, timer, visible])
  // Connection: only changes of the stale state (not the state at mount).
  const stale = useLiveDataStale()
  const lost = useMemo(() => actionsForEvent(handlers, 'CONNECTION_LOST'), [handlers])
  const restored = useMemo(() => actionsForEvent(handlers, 'CONNECTION_RESTORED'), [handlers])
  const connection = useRef({ stale, lost, restored })
  useEffect(() => {
    const before = connection.current.stale
    connection.current = { stale, lost, restored }
    if (before === stale) return
    if (stale) run('CONNECTION_LOST', lost)
    else run('CONNECTION_RESTORED', restored)
  }, [lost, restored, run, stale])
  const raised = useMemo(() => actionsForEvent(handlers, 'ALARM_RAISED'), [handlers])
  const cleared = useMemo(() => actionsForEvent(handlers, 'ALARM_CLEARED'), [handlers])
  // Alarms are only polled when the screen has alarm events.
  return raised.length || cleared.length ? (
    <ScreenAlarmEvents projectId={projectId} raised={raised} cleared={cleared} run={run} />
  ) : null
}
