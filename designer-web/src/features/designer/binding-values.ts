import type { DesignerWidget, WidgetBinding, WidgetConfig } from './designer.types'

export interface TagValueState {
  value: unknown
  quality: string
  timestamp: string
  datasourceId: string
}

export type TagValueSnapshot = Record<string, TagValueState>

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

export function resolveWidgetBindingValue(widget: DesignerWidget, snapshot: TagValueSnapshot = {}): unknown {
  const values = resolveWidgetBindingValues(widget, snapshot)
  const preferred = ['value', 'text', 'active', 'state', 'visible']
  for (const property of preferred) {
    if (property in values) return values[property]
  }
  return Object.values(values)[0]
}

export function tagBelongsToProject(tag: { projectId?: string }, projectId?: string): boolean {
  if (!projectId) return true
  // Responses without project metadata are already scoped by the project tags endpoint.
  return !tag.projectId || tag.projectId === projectId
}
