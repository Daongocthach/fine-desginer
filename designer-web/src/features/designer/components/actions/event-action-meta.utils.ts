import {
  AppWindow,
  Bell,
  CheckCheck,
  Code2,
  Focus,
  Languages,
  MonitorPlay,
  PencilLine,
  SquareX,
  type LucideIcon,
} from 'lucide-react'
import type { CodeAsset } from '@/features/project-code/types'
import type { DesignerWidget, WidgetAction } from '@/features/widgets/types'
import { actionTypeOf, type EventActionType, type EventOptions } from '@/features/widgets/utils/event-actions.utils'
import { model3DSettings } from '@/features/widgets/utils/model-3d.utils'
import type { TagOption } from '../../utils/tag-picker.utils'

export interface Model3DTargetOption {
  id: string
  name: string
  partNames: Record<string, string>
  objects: ReadonlyArray<{ id: string; name: string }>
}

/** Extracts MODEL_3D widgets on the screen as targets for FOCUS_3D actions. */
export function model3DTargetOptions(widgets: readonly DesignerWidget[] | undefined): Model3DTargetOption[] {
  if (!widgets?.length) return []
  return widgets
    .filter((widget) => widget.type.toUpperCase() === 'MODEL_3D')
    .map((widget) => {
      const settings = model3DSettings(widget.config)
      return {
        id: widget.id,
        name: widget.name || widget.type,
        partNames: settings.partNames,
        objects: settings.objects.map((item) => ({ id: item.id, name: item.name || item.id })),
      }
    })
}

/** Short one-line target summary shown on a collapsed action step. */
export function summarizeAction(
  action: WidgetAction,
  {
    pages,
    popups,
    tags,
    scripts,
    model3DWidgets = [],
    homeLabel = 'Home',
  }: {
    pages: ReadonlyArray<{ id: string; name: string }>
    popups: ReadonlyArray<{ id: string; name: string }>
    tags: readonly TagOption[]
    scripts: readonly CodeAsset[]
    model3DWidgets?: ReadonlyArray<{ id: string; name: string }>
    homeLabel?: string
  },
): string | undefined {
  const type = actionTypeOf(action)
  const config = (action.config ?? {}) as Record<string, unknown>

  switch (type) {
    case 'NAVIGATE_SCREEN':
      return pages.find((page) => page.id === action.target)?.name
    case 'OPEN_POPUP':
      return popups.find((popup) => popup.id === action.target)?.name
    case 'CLOSE_POPUP':
      return undefined
    case 'WRITE_TAG': {
      const tagName = tags.find((tag) => tag.id === action.target)?.name
      if (!tagName) return undefined
      const mode = typeof config.mode === 'string' ? config.mode : 'set'
      if (mode === 'toggle') return `${tagName} (toggle)`
      if (config.value !== undefined && config.value !== '') {
        return mode === 'increment' ? `${tagName} + ${String(config.value)}` : `${tagName} = ${String(config.value)}`
      }
      return tagName
    }
    case 'RUN_SCRIPT': {
      const script = scripts.find((item) => item.id === config.assetId)
      const fn = typeof config.function === 'string' ? config.function : undefined
      if (script && fn) return `${script.name} · ${fn}()`
      return script?.name ?? fn
    }
    case 'SET_LANGUAGE':
      return typeof config.locale === 'string' ? config.locale.toUpperCase() : undefined
    case 'NOTIFY':
      return typeof config.message === 'string' && config.message.trim() ? config.message.trim() : undefined
    case 'ACK_ALARMS':
      return undefined
    case 'FOCUS_3D': {
      const widgetName = model3DWidgets.find((widget) => widget.id === action.target)?.name
      const viewLabel =
        config.view === 'home'
          ? homeLabel
          : typeof config.partKey === 'string' && config.partKey.trim()
            ? config.partKey.trim()
            : undefined
      if (widgetName && viewLabel) return `${widgetName} · ${viewLabel}`
      return widgetName ?? viewLabel
    }
  }
}

export const ACTION_TYPE_ICONS: Record<EventActionType, LucideIcon> = {
  NAVIGATE_SCREEN: MonitorPlay,
  OPEN_POPUP: AppWindow,
  CLOSE_POPUP: SquareX,
  WRITE_TAG: PencilLine,
  RUN_SCRIPT: Code2,
  NOTIFY: Bell,
  SET_LANGUAGE: Languages,
  ACK_ALARMS: CheckCheck,
  FOCUS_3D: Focus,
}

/** Action types grouped for the "add action" menu, in display order. */
export const ACTION_TYPE_GROUPS: ReadonlyArray<{ key: string; types: readonly EventActionType[] }> = [
  { key: 'navigation', types: ['NAVIGATE_SCREEN', 'OPEN_POPUP', 'CLOSE_POPUP', 'FOCUS_3D'] },
  { key: 'data', types: ['WRITE_TAG', 'RUN_SCRIPT'] },
  { key: 'system', types: ['NOTIFY', 'SET_LANGUAGE', 'ACK_ALARMS'] },
]

/** Events that have chain-level options (shown in the collapsible options row). */
export function eventHasOptions(event: string, confirmable: boolean): boolean {
  return confirmable || event === 'VALUE_CHANGE' || event === 'TIMER' || event === 'WHILE_PRESSED'
}

/** Short pieces describing an event's options, e.g. ["2 tag", "wait 300ms", "confirm first"]. */
export function summarizeEventOptions(
  event: string,
  options: EventOptions,
  defaults: { debounceMs: number; timerMs: number; repeatMs: number },
  t: (key: string, values?: Record<string, unknown>) => string,
): string[] {
  const parts: string[] = []
  const key = (name: string) => `scripts.actions.optionsSummary.${name}`
  if (event === 'VALUE_CHANGE') {
    const count = options.tagIds?.length ?? 0
    parts.push(count ? t(key('tagCount'), { count }) : t(key('allTags')))
    parts.push(t(key('debounce'), { ms: options.debounceMs ?? defaults.debounceMs }))
  }
  if (event === 'TIMER') parts.push(t(key('interval'), { ms: options.intervalMs ?? defaults.timerMs }))
  if (event === 'WHILE_PRESSED') parts.push(t(key('interval'), { ms: options.intervalMs ?? defaults.repeatMs }))
  if (options.confirm?.enabled) parts.push(t(key('confirm')))
  return parts
}
