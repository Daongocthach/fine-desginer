import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget, WidgetBinding, WidgetConfig } from '../types'

function asConfig(binding: WidgetBinding): WidgetConfig {
  return binding.transform ?? binding.config ?? {}
}

function applyTransform(value: unknown, binding: WidgetBinding): unknown {
  const transform = asConfig(binding)
  if (typeof value === 'number') {
    let next = value
    if (typeof transform.multiplier === 'number') next *= transform.multiplier
    if (typeof transform.scale === 'number') next *= transform.scale
    if (typeof transform.offset === 'number') next += transform.offset
    if (typeof transform.min === 'number') next = Math.max(transform.min, next)
    if (typeof transform.max === 'number') next = Math.min(transform.max, next)
    return next
  }
  if (transform.invert === true && typeof value === 'boolean') return !value
  return value
}

/**
 * Convert a tag snapshot into widget property values. Invalid or missing tags
 * are ignored so a disconnected simulator cannot break preview rendering.
 */
export function resolveWidgetBindingValues(widget: DesignerWidget, snapshot: TagValueSnapshot = {}): WidgetConfig {
  return (widget.bindings ?? []).reduce<WidgetConfig>((values, binding) => {
    if (!binding.property || !binding.tagId || binding.bindingType === 'WRITE' || !(binding.tagId in snapshot))
      return values
    values[binding.property] = applyTransform(snapshot[binding.tagId].value, binding)
    return values
  }, {})
}

/**
 * Tag IDs that the given widgets read through their bindings (the same rule as
 * resolveWidgetBindingValues). Sorted and unique, so it is a stable query key
 * and the server only reads the tags that are actually on screen.
 */
export function boundTagIds(...widgetLists: Array<readonly DesignerWidget[] | undefined>): string[] {
  const tagIds = new Set<string>()
  for (const widgets of widgetLists) {
    for (const widget of widgets ?? []) {
      for (const binding of widget.bindings ?? []) {
        if (binding.property && binding.tagId && binding.bindingType !== 'WRITE') tagIds.add(binding.tagId)
      }
    }
  }
  return Array.from(tagIds).sort()
}

const PREFERRED_BOUND_PROPERTIES = ['value', 'text', 'active', 'state', 'visible']

/** The main value among already resolved binding values (see `resolveWidgetBindingValue`). */
export function primaryBindingValue(values: WidgetConfig): unknown {
  for (const property of PREFERRED_BOUND_PROPERTIES) {
    if (property in values) return values[property]
  }
  return Object.values(values)[0]
}

export function resolveWidgetBindingValue(widget: DesignerWidget, snapshot: TagValueSnapshot = {}): unknown {
  return primaryBindingValue(resolveWidgetBindingValues(widget, snapshot))
}

/**
 * True when the readings (value, quality and timestamp) of every tag the widget
 * reads are the same in both snapshots. Renderers use it to skip widgets whose
 * live values did not change.
 */
export function sameBoundTagValues(
  widget: DesignerWidget,
  previous: TagValueSnapshot | undefined,
  next: TagValueSnapshot | undefined,
): boolean {
  if (previous === next) return true
  for (const binding of widget.bindings ?? []) {
    if (!binding.tagId || binding.bindingType === 'WRITE') continue
    const before = previous?.[binding.tagId]
    const after = next?.[binding.tagId]
    if (
      Boolean(before) !== Boolean(after) ||
      !Object.is(before?.value, after?.value) ||
      before?.quality !== after?.quality ||
      before?.timestamp !== after?.timestamp
    )
      return false
  }
  return true
}

export function tagBelongsToProject(tag: { projectId?: string }, projectId?: string): boolean {
  if (!projectId) return true
  // Responses without project metadata are already scoped by the project tags endpoint.
  return !tag.projectId || tag.projectId === projectId
}
