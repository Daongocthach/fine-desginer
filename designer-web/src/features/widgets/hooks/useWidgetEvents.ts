import type { PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useScriptHost } from '@/features/project-code/script-host/script-host.context'
import type { TagValueSnapshot } from '@/features/tags/types'
import { useScreenLocalValues } from '@/features/project-code/script-host/screen-local-values'
import { createEventQueue, runActionChain } from '../utils/action-chain.utils'
import {
  actionKeyName,
  actionPartKey,
  actionsForEvent,
  DEFAULT_VALUE_CHANGE_DEBOUNCE_MS,
  eventOptionsOf,
  isConfirmableEvent,
} from '../utils/event-actions.utils'
import { executeEventAction, type ActionEventData } from '../utils/execute-action.utils'
import { useRuntimeActions } from './useRuntimeActions'
import { newestValues, useLatestTagValues } from './useLatestTagValues'
import type { DesignerWidget, TagWriter, WidgetAction } from '../types'

export type WidgetEventData = ActionEventData

/**
 * A value the widget committed just before a key press (the typed text of an input).
 * `saved` settles when the commit is written (a bound tag write); the KEY chain runs after it.
 */
export interface TypedKeyValue {
  value: unknown
  saved: Promise<unknown>
}

/** Pointer events: run in press order, never ask before writing (a dialog would end the press). */
export const PRESS_EVENTS = ['PRESS', 'RELEASE', 'WHILE_PRESSED'] as const
export type PressEvent = (typeof PRESS_EVENTS)[number]

interface WriteRequest {
  name: string
  value: unknown
  confirm: boolean
  message?: string
  title?: string
  confirmLabel?: string
  cancelLabel?: string
}

export interface UseWidgetEventsOptions {
  /** Widget with its effective actions (legacy script keys already converted). */
  widget: DesignerWidget
  runtime?: boolean
  disabled: boolean
  widgetName: string
  /** Bound values of the widget (what `ctx.values` sees). */
  boundValues: Record<string, unknown>
  values?: TagValueSnapshot
  /** The control already writes this tag itself: a CLICK write of the same tag is skipped. */
  skipWriteTagId?: string
  /** The widget asks before writing (a button's "require confirmation"). KEY chains ask only for their own writes. */
  widgetConfirms: boolean
  widgetConfirmMessage?: string
  requestWrite: (request: WriteRequest) => Promise<boolean>
  onNavigate?: (screenId: string) => void
  onOpenPopup?: (id: string, tagMap?: PopupTagMap) => void
  onClosePopup?: () => void
  onWriteTag?: TagWriter
}

/**
 * Runs the action chains of a widget's events at runtime: CLICK and
 * INPUT_CHANGE when dispatched, LOAD once on mount, VALUE_CHANGE when the
 * watched bound values change (debounced). Each (widget, event) has a queue:
 * one run at a time and at most one waiting, the newest.
 */
export function useWidgetEvents(options: UseWidgetEventsOptions) {
  const host = useScriptHost()
  const runtimeActions = useRuntimeActions()
  const latestValues = useLatestTagValues()
  const latest = useRef(options)
  const hostRef = useRef(host)
  const actionsRef = useRef(runtimeActions)
  useEffect(() => {
    latest.current = options
    hostRef.current = host
    actionsRef.current = runtimeActions
  })
  const [queue] = useState(createEventQueue)
  // Screen-local values: a KEY chain reads the typed text through `ctx.widget(...).value()` (see dispatchKey).
  const localValues = useScreenLocalValues()
  const { widget, runtime } = options
  const chains = useMemo(() => {
    const actions = widget.actions ?? []
    return {
      CLICK: actionsForEvent(actions, 'CLICK'),
      LOAD: actionsForEvent(actions, 'LOAD'),
      VALUE_CHANGE: actionsForEvent(actions, 'VALUE_CHANGE'),
      INPUT_CHANGE: actionsForEvent(actions, 'INPUT_CHANGE'),
      PART_CLICK: actionsForEvent(actions, 'PART_CLICK'),
      PRESS: actionsForEvent(actions, 'PRESS'),
      RELEASE: actionsForEvent(actions, 'RELEASE'),
      WHILE_PRESSED: actionsForEvent(actions, 'WHILE_PRESSED'),
      KEY: actionsForEvent(actions, 'KEY'),
    }
  }, [widget.actions])

  const execute = useCallback(
    (action: WidgetAction, event: string, data: WidgetEventData) => {
      const current = latest.current
      const pressEvent = (PRESS_EVENTS as readonly string[]).includes(event)
      return executeEventAction(action, event, data, {
        ...actionsRef.current,
        // Read at run time: the widget may not have re-rendered since the tags its actions read changed.
        values: newestValues(latestValues, current.values),
        host: hostRef.current,
        onNavigate: current.onNavigate,
        onOpenPopup: current.onOpenPopup,
        onClosePopup: current.onClosePopup,
        onWriteTag: current.onWriteTag,
        confirmWrite: pressEvent
          ? undefined
          : (value, message) =>
              current.requestWrite({
                name: current.widgetName,
                value,
                confirm: true,
                message: message || current.widgetConfirmMessage,
              }),
        alwaysConfirm: !pressEvent && event !== 'KEY' && current.widgetConfirms,
        skipWriteTagId: current.skipWriteTagId,
        widget: { id: current.widget.id, name: current.widgetName },
        boundValues: current.boundValues,
        source: `${current.widgetName} · ${event}`,
      })
    },
    [latestValues],
  )

  /** The operator's go-ahead for a chain with "ask for confirmation"; true when none is required. */
  const confirmChain = useCallback((event: string, chain: readonly WidgetAction[]) => {
    const confirm = isConfirmableEvent(event) ? eventOptionsOf(chain).confirm : undefined
    if (!confirm) return Promise.resolve(true)
    return latest.current.requestWrite({
      name: latest.current.widgetName,
      value: undefined,
      confirm: true,
      message: confirm.message,
      title: confirm.title,
      confirmLabel: confirm.confirmLabel,
      cancelLabel: confirm.cancelLabel,
    })
  }, [])

  const dispatch = useCallback(
    (event: Exclude<keyof typeof chains, PressEvent | 'KEY'>, data: WidgetEventData = {}) => {
      if (!latest.current.runtime || latest.current.disabled) return
      // PART_CLICK runs the chain of the clicked part only, each part with its own queue.
      const part = event === 'PART_CLICK' ? data.targetId : undefined
      const chain = part ? chains[event].filter((action) => actionPartKey(action) === part) : chains[event]
      if (!chain.length) return
      const queueKey = part ? `${event}:${part}` : event
      const run = () => runActionChain(chain, (action) => execute(action, event, data))
      // Without a confirmation the chain starts at once; Cancel skips every action of it.
      const confirmed = isConfirmableEvent(event) && eventOptionsOf(chain).confirm
      queue.enqueue(queueKey, confirmed ? async () => ((await confirmChain(event, chain)) ? run() : undefined) : run)
    },
    [chains, confirmChain, execute, queue],
  )

  /**
   * KEY: runs the actions whose `config.key` is `key`, in the widget's KEY queue. The chain waits for the
   * typed value's save, and that value is what `ctx.widget(...).value()` returns during the chain.
   * Not gated by the widget's own confirmation; respects `disabled` and runtime like CLICK.
   */
  const dispatchKey = useCallback(
    (key: string, typed?: TypedKeyValue) => {
      const current = latest.current
      if (!current.runtime || current.disabled) return
      const chain = chains.KEY.filter((action) => actionKeyName(action) === key)
      if (!chain.length) return
      const widgetId = current.widget.id
      const run = () => runActionChain(chain, (action) => execute(action, 'KEY', { key, value: typed?.value }))
      queue.enqueue(`KEY:${key}`, async () => {
        if (!typed) return run()
        await typed.saved.then(
          () => undefined,
          () => undefined,
        )
        if (typed.value === undefined || !localValues) return run()
        localValues.setDraft(widgetId, String(typed.value))
        try {
          return await run()
        } finally {
          localValues.setDraft(widgetId, null)
        }
      })
    },
    [chains, execute, localValues, queue],
  )

  /**
   * Runs a PRESS / RELEASE / WHILE_PRESSED chain now (the caller orders the runs).
   * Not gated by `disabled`: a RELEASE must follow its PRESS even if the widget was disabled meanwhile.
   */
  const runPressEvent = useCallback(
    (event: PressEvent) => {
      if (!latest.current.runtime || !chains[event].length) return Promise.resolve()
      return runActionChain(chains[event], (action) => execute(action, event, {}))
    },
    [chains, execute],
  )

  // LOAD: once per mounted widget at runtime.
  const loaded = useRef(false)
  useEffect(() => {
    if (!runtime || loaded.current || !chains.LOAD.length) return
    loaded.current = true
    dispatch('LOAD')
  }, [chains.LOAD.length, dispatch, runtime])

  // VALUE_CHANGE: the watched tags (or every bound value) changed.
  const valueOptions = useMemo(() => eventOptionsOf(chains.VALUE_CHANGE), [chains.VALUE_CHANGE])
  const watched = valueOptions.tagIds?.length
    ? JSON.stringify(valueOptions.tagIds.map((tagId) => options.values?.[tagId]?.value ?? null))
    : JSON.stringify(options.boundValues)
  const previous = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!runtime || !chains.VALUE_CHANGE.length) return
    const before = previous.current
    previous.current = watched
    // The first values are not a change (like the legacy onChange).
    if (before === undefined || before === watched) return
    const changedTag = valueOptions.tagIds?.find((tagId, index) => {
      const old = (JSON.parse(before) as unknown[])[index]
      return JSON.stringify(old) !== JSON.stringify(latest.current.values?.[tagId]?.value ?? null)
    })
    const timer = setTimeout(
      () =>
        dispatch('VALUE_CHANGE', {
          tagId: changedTag,
          value: changedTag ? latest.current.values?.[changedTag]?.value : undefined,
        }),
      valueOptions.debounceMs ?? DEFAULT_VALUE_CHANGE_DEBOUNCE_MS,
    )
    return () => clearTimeout(timer)
  }, [chains.VALUE_CHANGE.length, dispatch, runtime, valueOptions.debounceMs, valueOptions.tagIds, watched])

  return { chains, dispatch, dispatchKey, runPressEvent }
}
