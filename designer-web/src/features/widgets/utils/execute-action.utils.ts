import { popupTagMapOf, type PopupTagMap } from './popup-params.utils'
import type { ScriptHostController } from '@/features/project-code/script-host/script-host'
import type { TagValueSnapshot } from '@/features/tags/types'
import {
  actionTypeOf,
  DEFAULT_FOCUS_3D_DISTANCE,
  DEFAULT_FOCUS_3D_DURATION_MS,
  MAX_FOCUS_3D_DISTANCE,
  MAX_FOCUS_3D_DURATION_MS,
  MAX_NOTIFY_MESSAGE_LENGTH,
  MIN_FOCUS_3D_DISTANCE,
  MIN_FOCUS_3D_DURATION_MS,
  NOTIFY_TONES,
  type NotifyTone,
  type RunScriptConfig,
} from './event-actions.utils'
import type { Focus3DCommand } from './model-3d-runtime-registry'
import { writeTagActionValue, type WriteTagActionConfig } from './widget-actions.utils'
import type { TagWriter, WidgetAction } from '../types'

export interface ActionEventData {
  targetId?: string
  /** KEY: the key name pressed (`event.key`). */
  key?: string
  value?: unknown
  checked?: boolean
  tagId?: string
  /** ALARM_RAISED / ALARM_CLEARED: the alarm (definition id), its event, text and priority (1 = critical). */
  alarmId?: string
  alarmEventId?: string
  alarmName?: string
  severity?: number
}

export interface ActionContext {
  values?: TagValueSnapshot
  host: ScriptHostController | null
  onNavigate?: (screenId: string) => void
  onOpenPopup?: (id: string, tagMap?: PopupTagMap) => void
  onClosePopup?: () => void
  onWriteTag?: TagWriter
  /**
   * Runtime SCADA actions; absent on the design canvas and thumbnails (the actions then do nothing).
   * They resolve `false` when they failed and already told the operator.
   */
  onAcknowledgeAlarms?: (alarmIds?: string[]) => Promise<boolean | void>
  onNotify?: (message: string, tone: NotifyTone) => void
  onSetLanguage?: (locale: string) => boolean | void
  /** Runtime only: flies a MODEL_3D widget's camera to a part or back to its home view. */
  onFocus3D?: (widgetId: string, command: Focus3DCommand) => void
  /** Asks the operator before a write; absent for unattended events (timers, tag changes). */
  confirmWrite?: (value: unknown, message?: string) => Promise<boolean>
  /** Every write asks first (a button's "require confirmation"). */
  alwaysConfirm?: boolean
  /** A CLICK write of this tag is skipped (the control writes it itself). */
  skipWriteTagId?: string
  /** What `ctx` describes: the calling widget and its bound values. */
  widget?: { id: string; name: string }
  boundValues?: Record<string, unknown>
  /** Console label, e.g. "Pump 1 · CLICK". */
  source: string
}

function stringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const ids = value.filter((id): id is string => typeof id === 'string' && id !== '')
  return ids.length ? ids : undefined
}

/** Failure already reported to the operator (e.g. by the tag writer's toast). */
export class ReportedActionError extends Error {}

/**
 * Runs one action of an event chain. Resolves `false` when the chain must stop
 * quietly (a write confirmation was declined) and throws on failure.
 */
export async function executeEventAction(
  action: WidgetAction,
  event: string,
  data: ActionEventData,
  context: ActionContext,
): Promise<boolean | void> {
  const target = action.target?.trim()
  const type = actionTypeOf(action)
  if (type === 'NAVIGATE_SCREEN') {
    if (target) context.onNavigate?.(target)
    return
  }
  if (type === 'OPEN_POPUP') {
    if (!target) return
    // A parameterized popup gets the tags its opener passes.
    const tagMap = popupTagMapOf(action.config)
    if (tagMap) context.onOpenPopup?.(target, tagMap)
    else context.onOpenPopup?.(target)
    return
  }
  if (type === 'CLOSE_POPUP') {
    context.onClosePopup?.()
    return
  }
  if (type === 'WRITE_TAG') {
    if (!target || !context.onWriteTag) return
    if ((event === 'CLICK' || event === 'KEY') && target === context.skipWriteTagId) return
    const config = action.config as WriteTagActionConfig | undefined
    const next = writeTagActionValue(config, context.values?.[target]?.value)
    if (next === undefined) return
    if ((config?.confirm === true || context.alwaysConfirm) && context.confirmWrite) {
      if (!(await context.confirmWrite(next, config?.confirmMessage))) return false
    }
    // The writer reports its own failures; the chain just stops.
    if ((await context.onWriteTag(target, next)) === false) throw new ReportedActionError()
    return
  }
  if (type === 'ACK_ALARMS') {
    if (!context.onAcknowledgeAlarms) return
    // No alarm ids: every unacknowledged alarm.
    const alarmIds = stringList((action.config as Record<string, unknown> | undefined)?.alarmIds)
    if ((await context.onAcknowledgeAlarms(alarmIds)) === false) throw new ReportedActionError()
    return
  }
  if (type === 'NOTIFY') {
    const config = (action.config ?? {}) as Record<string, unknown>
    const message = typeof config.message === 'string' ? config.message.trim().slice(0, MAX_NOTIFY_MESSAGE_LENGTH) : ''
    if (!context.onNotify || !message) return
    const tone = (NOTIFY_TONES as readonly unknown[]).includes(config.tone) ? (config.tone as NotifyTone) : 'info'
    context.onNotify(message, tone)
    return
  }
  if (type === 'SET_LANGUAGE') {
    const locale = (action.config as Record<string, unknown> | undefined)?.locale
    if (!context.onSetLanguage || typeof locale !== 'string' || !locale) return
    if (context.onSetLanguage(locale) === false) throw new ReportedActionError()
    return
  }
  if (type === 'FOCUS_3D') {
    if (!target || !context.onFocus3D) return
    const config = (action.config ?? {}) as Record<string, unknown>
    const rawDuration = config.duration
    const duration =
      typeof rawDuration === 'number' && Number.isFinite(rawDuration)
        ? Math.min(MAX_FOCUS_3D_DURATION_MS, Math.max(MIN_FOCUS_3D_DURATION_MS, Math.round(rawDuration)))
        : DEFAULT_FOCUS_3D_DURATION_MS
    if (config.view === 'home') {
      context.onFocus3D(target, { view: 'home', duration })
      return
    }
    const partKey = typeof config.partKey === 'string' ? config.partKey.trim() : ''
    if (!partKey) return
    const rawDistance = config.distance
    const distance =
      typeof rawDistance === 'number' && Number.isFinite(rawDistance)
        ? Math.min(MAX_FOCUS_3D_DISTANCE, Math.max(MIN_FOCUS_3D_DISTANCE, rawDistance))
        : DEFAULT_FOCUS_3D_DISTANCE
    context.onFocus3D(target, { partKey, distance, duration })
    return
  }
  if (type === 'RUN_SCRIPT') {
    const config = (action.config ?? {}) as Partial<RunScriptConfig>
    // No host (design canvas, thumbnails): scripts do not run there.
    if (!context.host || !config.assetId || !config.function) return
    await context.host.run({
      assetId: config.assetId,
      fn: config.function,
      args: config.args,
      event: { type: event, ...data },
      values: context.boundValues ?? {},
      widget: context.widget,
      readTagIds: config.readTagIds,
      writeTagIds: config.writeTagIds,
      source: context.source,
    })
  }
}
