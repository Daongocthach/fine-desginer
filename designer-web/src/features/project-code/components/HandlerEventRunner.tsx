import type { PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EventHandler } from '@/features/event-handlers/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { TagWriter, WidgetAction } from '@/features/widgets/types'
import { createEventQueue, runActionChain } from '@/features/widgets/utils/action-chain.utils'
import {
  actionsForEvent,
  DEFAULT_VALUE_CHANGE_DEBOUNCE_MS,
  eventOptionsOf,
  MIN_TIMER_INTERVAL_MS,
} from '@/features/widgets/utils/event-actions.utils'
import { executeEventAction, type ActionEventData } from '@/features/widgets/utils/execute-action.utils'
import { useScriptHost } from '../script-host/script-host.context'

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

function useHandlerExecutor(label: string, callbacks: HandlerCallbacks) {
  const host = useScriptHost()
  const latest = useRef({ callbacks, host })
  useEffect(() => {
    latest.current = { callbacks, host }
  })
  const [queue] = useState(createEventQueue)
  return useMemo(() => {
    const run = (event: string, chain: readonly WidgetAction[], data: ActionEventData = {}) => {
      if (!chain.length) return
      queue.enqueue(event, () =>
        runActionChain(chain, (action) => {
          const { callbacks: current, host: scriptHost } = latest.current
          return executeEventAction(action, event, data, {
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
 * is visible. Runs in the screen's script host.
 */
export function ScreenEventRunner({
  handlers,
  screenName,
  ...callbacks
}: { handlers: readonly EventHandler[]; screenName: string } & HandlerCallbacks) {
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
  return null
}

/**
 * Project events: RUNTIME_START once per runtime session, TAG_CHANGE when one
 * of its tags changes (debounced). They run in the project's script host, on
 * every client that has the runtime open.
 */
export function ProjectEventRunner({
  handlers,
  projectName,
  ...callbacks
}: { handlers: readonly EventHandler[]; projectName: string } & HandlerCallbacks) {
  const run = useHandlerExecutor(projectName, callbacks)
  const start = useMemo(() => actionsForEvent(handlers, 'RUNTIME_START'), [handlers])
  const tagChange = useMemo(() => actionsForEvent(handlers, 'TAG_CHANGE'), [handlers])
  const started = useRef(false)
  useEffect(() => {
    if (started.current || !start.length) return
    started.current = true
    run('RUNTIME_START', start)
  }, [run, start])
  const options = useMemo(() => eventOptionsOf(tagChange), [tagChange])
  const watched = JSON.stringify((options.tagIds ?? []).map((tagId) => callbacks.values?.[tagId]?.value ?? null))
  const previous = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!tagChange.length || !options.tagIds?.length) return
    const before = previous.current
    previous.current = watched
    if (before === undefined || before === watched) return
    const oldValues = JSON.parse(before) as unknown[]
    const nowValues = JSON.parse(watched) as unknown[]
    const index = nowValues.findIndex((value, i) => JSON.stringify(value) !== JSON.stringify(oldValues[i]))
    const tagId = index >= 0 ? options.tagIds[index] : undefined
    const timer = setTimeout(
      () => run('TAG_CHANGE', tagChange, { tagId, value: index >= 0 ? nowValues[index] : undefined }),
      options.debounceMs ?? DEFAULT_VALUE_CHANGE_DEBOUNCE_MS,
    )
    return () => clearTimeout(timer)
  }, [options, run, tagChange, watched])
  return null
}
