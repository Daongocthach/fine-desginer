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

export function resolveWidgetBindingValue(widget: DesignerWidget, snapshot: TagValueSnapshot = {}): unknown {
  const values = resolveWidgetBindingValues(widget, snapshot)
  const preferred = ['value', 'text', 'active', 'state', 'visible']
  for (const property of preferred) {
    if (property in values) return values[property]
  }
  return Object.values(values)[0]
}

export function tagBelongsToProject(
  tag: { projectId?: string; datasource?: { projectId?: string; gateway?: { projectId?: string } } },
  projectId?: string,
): boolean {
  if (!projectId) return true
  const tagProjectId = tag.projectId ?? tag.datasource?.projectId ?? tag.datasource?.gateway?.projectId
  // Older API responses omit project metadata but are already permission scoped.
  return !tagProjectId || tagProjectId === projectId
}
