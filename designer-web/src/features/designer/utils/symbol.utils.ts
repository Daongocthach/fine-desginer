import type {
  DesignerTag,
  DesignerWidget,
  WidgetBinding,
  WidgetConfig,
  WidgetCreateInput,
} from '@/features/widgets/types'
import { escapeTemplateText, readTextTemplate } from '@/features/widgets/utils/text-template'
import { createWidgetId } from '@/features/widgets/utils/widget-model.utils'
import { defaultBindingProperty } from './binding.utils'
import { roundToTenth } from './precision.utils'
import { boundsOf, isContainer, topLevelSelection } from './widget-arrange.utils'
import { collectWithDescendants } from './widget-clipboard.utils'

/**
 * A reusable component: widgets with geometry relative to the component's
 * top-left corner. `id`/`parentWidgetId` are local ids that only link the
 * widgets of the definition; every insert gets fresh ids.
 */
export interface SymbolDefinition {
  width: number
  height: number
  widgets: SymbolWidget[]
}

export interface SymbolWidget {
  id: string
  type: string
  name?: string
  parentWidgetId?: string | null
  x: number
  y: number
  width: number
  height: number
  rotation: number
  zIndex: number
  visible?: boolean
  config: WidgetConfig
  bindings: WidgetBinding[]
  actions: DesignerWidget['actions']
}

/** Placeholders replaced in texts and names when a template is repeated for tags. */
export const TAG_PLACEHOLDERS = ['{{tag.name}}', '{{tag.address}}', '{{tag.unit}}', '{{index}}'] as const

/** Definition of the selected widgets (and their children), relative to their bounds. */
export function createSymbolDefinition(
  widgets: readonly DesignerWidget[],
  selectedIds: readonly string[],
): SymbolDefinition | null {
  const roots = topLevelSelection(widgets, selectedIds)
  const bounds = boundsOf(roots)
  if (!bounds) return null
  const members = collectWithDescendants(
    widgets,
    roots.map((widget) => widget.id),
  )
  const memberIds = new Set(members.map((widget) => widget.id))
  const minZ = Math.min(...members.map((widget) => widget.zIndex))
  return {
    width: Math.max(1, roundToTenth(bounds.width)),
    height: Math.max(1, roundToTenth(bounds.height)),
    widgets: members.map((widget) => ({
      id: widget.id,
      type: widget.type,
      name: widget.name,
      parentWidgetId: widget.parentWidgetId && memberIds.has(widget.parentWidgetId) ? widget.parentWidgetId : null,
      x: roundToTenth(widget.x - bounds.x),
      y: roundToTenth(widget.y - bounds.y),
      width: widget.width,
      height: widget.height,
      rotation: widget.rotation,
      zIndex: widget.zIndex - minZ,
      visible: widget.visible,
      config: structuredClone(widget.config),
      bindings: (widget.bindings ?? []).map((binding) => ({
        property: binding.property,
        tagId: binding.tagId,
        bindingType: binding.bindingType,
        transform: structuredClone(binding.transform ?? binding.config ?? {}),
        ...(binding.expression ? { expression: binding.expression } : {}),
      })),
      actions: (widget.actions ?? []).map((action) => ({
        event: action.event,
        action: action.action ?? action.type,
        target: action.target,
        config: structuredClone(action.config ?? {}),
      })),
    })),
  }
}

/** Accepts definitions stored by the server; anything malformed yields null. */
export function parseSymbolDefinition(value: unknown): SymbolDefinition | null {
  if (!value || typeof value !== 'object') return null
  const definition = value as Partial<SymbolDefinition>
  if (typeof definition.width !== 'number' || typeof definition.height !== 'number') return null
  if (!Array.isArray(definition.widgets) || definition.widgets.length === 0) return null
  const widgets = definition.widgets.filter(
    (widget): widget is SymbolWidget =>
      Boolean(widget) && typeof widget.type === 'string' && typeof widget.id === 'string',
  )
  return widgets.length ? { width: definition.width, height: definition.height, widgets } : null
}

function replacePlaceholders(text: string, values: Record<string, string>): string {
  let next = text
  for (const [key, value] of Object.entries(values)) next = next.split(key).join(value)
  return next
}

function replaceInConfig(config: WidgetConfig, values: Record<string, string>): WidgetConfig {
  const result: WidgetConfig = {}
  for (const [key, value] of Object.entries(config)) {
    if (typeof value === 'string') result[key] = replacePlaceholders(value, values)
    else if (Array.isArray(value))
      result[key] = value.map((item) =>
        typeof item === 'string'
          ? replacePlaceholders(item, values)
          : item && typeof item === 'object'
            ? replaceInConfig(item as WidgetConfig, values)
            : item,
      )
    else if (value && typeof value === 'object') result[key] = replaceInConfig(value as WidgetConfig, values)
    else result[key] = value
  }
  return result
}

/**
 * Text template of an inserted copy: like bindings, every linked variable
 * targets `tag`; placeholder values are inserted as literal text.
 */
function instantiateTextTemplate(
  original: WidgetConfig,
  config: WidgetConfig,
  values: Record<string, string> | null,
  tag: InstantiateOptions['tag'],
): WidgetConfig {
  const template = readTextTemplate(original.textTemplate)
  if (!template) return config
  const escaped = values
    ? Object.fromEntries(Object.entries(values).map(([key, value]) => [key, escapeTemplateText(value)]))
    : null
  return {
    ...config,
    textTemplate: {
      ...template,
      source: escaped ? replacePlaceholders(template.source, escaped) : template.source,
      variables: template.variables.map((variable) => ({ ...variable, tagId: tag ? tag.id : variable.tagId })),
    },
  }
}

export interface InstantiateOptions {
  /** Every binding (and write action) of the copy targets this tag instead. */
  tag?: Pick<DesignerTag, 'id' | 'name' | 'address' | 'unit'>
  /** 1-based number of the copy, for the `{{index}}` placeholder. */
  index?: number
  /** Parent of the copy's root widgets (e.g. a container it is dropped into). */
  parentWidgetId?: string | null
}

/**
 * Widgets to add for one insert of `definition` with its top-left corner at
 * `at`, stacked from `baseZ` upward. Ids are new; links between the widgets
 * are kept.
 */
export function instantiateSymbol(
  definition: SymbolDefinition,
  at: { x: number; y: number },
  screenId: string,
  baseZ: number,
  options: InstantiateOptions = {},
): WidgetCreateInput[] {
  const idMap = new Map(definition.widgets.map((widget) => [widget.id, createWidgetId()]))
  const tag = options.tag
  const placeholders: Record<string, string> = {
    '{{tag.name}}': tag?.name ?? '',
    '{{tag.address}}': tag?.address ?? '',
    '{{tag.unit}}': tag?.unit ?? '',
    '{{index}}': options.index === undefined ? '' : String(options.index),
  }
  const replace = Boolean(tag) || options.index !== undefined
  const hasBinding = definition.widgets.some(
    (widget) =>
      widget.bindings.some((binding) => binding.tagId) ||
      Boolean(readTextTemplate(widget.config?.textTemplate)?.variables.length),
  )
  // Without any binding in the template, the tag goes to its first non-container widget.
  const autoBindId = tag && !hasBinding ? definition.widgets.find((widget) => !isContainer(widget))?.id : undefined
  return definition.widgets.map((widget) => {
    const parentWidgetId = widget.parentWidgetId
      ? (idMap.get(widget.parentWidgetId) ?? null)
      : (options.parentWidgetId ?? null)
    let bindings: WidgetBinding[] = widget.bindings.map((binding) => ({
      ...structuredClone(binding),
      tagId: tag && binding.tagId ? tag.id : binding.tagId,
    }))
    if (tag && widget.id === autoBindId)
      bindings = [{ property: defaultBindingProperty(widget.type), tagId: tag.id, bindingType: 'READ', transform: {} }]
    return {
      id: idMap.get(widget.id),
      screenId,
      type: widget.type,
      name: replace && widget.name ? replacePlaceholders(widget.name, placeholders) : widget.name,
      parentWidgetId,
      x: Math.max(0, roundToTenth(at.x + widget.x)),
      y: Math.max(0, roundToTenth(at.y + widget.y)),
      width: widget.width,
      height: widget.height,
      rotation: widget.rotation ?? 0,
      zIndex: baseZ + widget.zIndex,
      visible: widget.visible ?? true,
      config: instantiateTextTemplate(
        widget.config ?? {},
        replace ? replaceInConfig(widget.config ?? {}, placeholders) : structuredClone(widget.config ?? {}),
        replace ? placeholders : null,
        tag,
      ),
      bindings,
      actions: (widget.actions ?? []).map((action) => {
        const isWrite = (action.action ?? action.type)?.toUpperCase() === 'WRITE_TAG'
        // Targets inside the definition (e.g. a popup a card opens) follow the new widget ids.
        const target = tag && isWrite ? tag.id : action.target ? (idMap.get(action.target) ?? action.target) : action.target
        return { ...structuredClone(action), target }
      }),
    }
  })
}

export interface TagArrayLayout {
  columns: number
  gapX: number
  gapY: number
  origin: { x: number; y: number }
}

/** Top-left corner of grid cell `index` for items of `size`. */
export function gridCell(index: number, size: { width: number; height: number }, layout: TagArrayLayout) {
  const columns = Math.max(1, Math.floor(layout.columns))
  const column = index % columns
  const row = Math.floor(index / columns)
  return {
    x: layout.origin.x + column * (size.width + layout.gapX),
    y: layout.origin.y + row * (size.height + layout.gapY),
  }
}

/** Size of the whole grid of `count` items. */
export function gridSize(count: number, size: { width: number; height: number }, layout: TagArrayLayout) {
  const columns = Math.max(1, Math.min(count, Math.floor(layout.columns)))
  const rows = Math.ceil(count / Math.max(1, Math.floor(layout.columns)))
  return {
    width: columns * size.width + Math.max(0, columns - 1) * layout.gapX,
    height: rows * size.height + Math.max(0, rows - 1) * layout.gapY,
  }
}

/**
 * Repeats `definition` once per tag in a grid. Every copy is bound to its tag
 * (see `instantiateSymbol`), so one designed card becomes a dashboard of N
 * cards built from ordinary widgets.
 */
export function generateTagArray(
  definition: SymbolDefinition,
  tags: ReadonlyArray<Pick<DesignerTag, 'id' | 'name' | 'address' | 'unit'>>,
  layout: TagArrayLayout,
  screenId: string,
  baseZ: number,
  firstCell = 0,
): WidgetCreateInput[] {
  const perCopy = Math.max(...definition.widgets.map((widget) => widget.zIndex)) + 1
  return tags.flatMap((tag, index) =>
    instantiateSymbol(definition, gridCell(index + firstCell, definition, layout), screenId, baseZ + index * perCopy, {
      tag,
      index: index + 1,
    }),
  )
}
