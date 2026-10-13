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
  /** Tags the template needs; on insert they are matched by name (`prefix + suffix`, see `matchSlotTags`). */
  slots?: TemplateSlot[]
  /** Prefix of the tag names the template was saved with (e.g. `P101_`), the default on insert. */
  slotPrefix?: string
}

/**
 * A tag a template needs. Built-in templates bind slots through `slotBindings`;
 * a saved component keeps its real bindings and the slot key is the tag id it
 * was saved with, so the slot replaces that tag.
 */
export interface TemplateSlot {
  key: string
  /** Shown in the binding dialog, e.g. "Bơm 01 · Tốc độ". */
  label: string
  /** Tag name after the prefix, e.g. `Speed` for `P101_Speed`. */
  suffix: string
}

/** Binding a built-in template creates when its slot gets a tag. */
export interface SlotBinding {
  property: string
  slot: string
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
  slotBindings?: SlotBinding[]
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
  if (!widgets.length) return null
  const slots = Array.isArray(definition.slots)
    ? definition.slots.filter(
        (slot): slot is TemplateSlot =>
          Boolean(slot) && typeof slot.key === 'string' && typeof slot.suffix === 'string',
      )
    : []
  return {
    width: definition.width,
    height: definition.height,
    widgets,
    ...(slots.length
      ? {
          slots: slots.map((slot) => ({ ...slot, label: typeof slot.label === 'string' ? slot.label : slot.suffix })),
        }
      : {}),
    ...(typeof definition.slotPrefix === 'string' ? { slotPrefix: definition.slotPrefix } : {}),
  }
}

/* ------------------------------------------------------------ tag slots */

/** Characters a tag-name prefix may end with (`P101_`, `Line1.`, `ST-1/`). */
const NAME_SEPARATORS = ['_', '.', '-', '/', ':', ' ']
const ALNUM = /[\p{L}\p{N}]/u

/** Name compared without case and separators, so `P101_Speed` matches `p101.speed`. */
export function normalizeTagName(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}

/** Ids of the tags a definition uses (bindings, text variables, write targets), in order. */
export function symbolTagIds(definition: SymbolDefinition): string[] {
  const ids: string[] = []
  const add = (id: unknown) => {
    if (typeof id === 'string' && id && !ids.includes(id)) ids.push(id)
  }
  for (const widget of definition.widgets) {
    widget.bindings.forEach((binding) => add(binding.tagId))
    readTextTemplate(widget.config?.textTemplate)?.variables.forEach((variable) => add(variable.tagId))
    ;(widget.actions ?? []).forEach((action) => {
      if ((action.action ?? action.type)?.toUpperCase() === 'WRITE_TAG') add(action.target)
    })
  }
  return ids
}

/** Longest common start of `names`, cut back to its last separator (never ends inside a word). */
export function commonNamePrefix(names: readonly string[]): string {
  if (names.length === 0) return ''
  let prefix = names[0]
  for (const name of names.slice(1)) {
    let index = 0
    while (index < prefix.length && index < name.length && prefix[index].toLowerCase() === name[index].toLowerCase())
      index++
    prefix = prefix.slice(0, index)
  }
  const cut = Math.max(...NAME_SEPARATORS.map((separator) => prefix.lastIndexOf(separator)))
  return cut >= 0 ? prefix.slice(0, cut + 1) : ''
}

/**
 * Slots of a saved component: one per tag it uses, named by the tag name
 * without the prefix the tags share. Inserting it with another prefix
 * (`P101_` → `P102_`) then binds the matching tags of the other device.
 */
export function deriveSymbolSlots(
  definition: SymbolDefinition,
  tags: ReadonlyArray<Pick<DesignerTag, 'id' | 'name'>>,
): { slots: TemplateSlot[]; slotPrefix: string } {
  const byId = new Map(tags.map((tag) => [tag.id, tag]))
  const named = symbolTagIds(definition).flatMap((id) => {
    const tag = byId.get(id)
    return tag ? [{ id, name: tag.name }] : []
  })
  const slotPrefix = commonNamePrefix(named.map((item) => item.name))
  return {
    slotPrefix,
    slots: named.map(({ id, name }) => ({ key: id, label: name, suffix: name.slice(slotPrefix.length) })),
  }
}

/** Slots of a definition: stored ones, else derived from the tags it is bound to. */
export function slotsOf(
  definition: SymbolDefinition,
  tags: ReadonlyArray<Pick<DesignerTag, 'id' | 'name'>>,
): { slots: TemplateSlot[]; slotPrefix: string } {
  if (definition.slots?.length) return { slots: definition.slots, slotPrefix: definition.slotPrefix ?? '' }
  return deriveSymbolSlots(definition, tags)
}

/**
 * Tag of each slot for `prefix`: the tag named `prefix + suffix` (any case),
 * else the one whose name only differs in separators. Slots without a match
 * are left out.
 */
export function matchSlotTags(
  slots: readonly TemplateSlot[],
  tags: ReadonlyArray<Pick<DesignerTag, 'id' | 'name'>>,
  prefix: string,
): Record<string, string> {
  const exact = new Map<string, string>()
  const loose = new Map<string, string>()
  for (const tag of tags) {
    const lower = tag.name.toLowerCase()
    const normalized = normalizeTagName(tag.name)
    if (!exact.has(lower)) exact.set(lower, tag.id)
    if (normalized && !loose.has(normalized)) loose.set(normalized, tag.id)
  }
  const result: Record<string, string> = {}
  for (const slot of slots) {
    const name = `${prefix}${slot.suffix}`
    const id = exact.get(name.toLowerCase()) ?? (normalizeTagName(name) ? loose.get(normalizeTagName(name)) : undefined)
    if (id) result[slot.key] = id
  }
  return result
}

/** Part of `name` before its last `count` letters/digits. */
function prefixBefore(name: string, count: number): string {
  let index = name.length
  let seen = 0
  while (index > 0 && seen < count) {
    index--
    if (ALNUM.test(name[index])) seen++
  }
  return name.slice(0, index)
}

export interface SlotPrefixSuggestion {
  prefix: string
  /** Slots that would get a tag with this prefix. */
  matches: number
}

/**
 * Prefixes under which the project has tags for the slots (e.g. `P101_`,
 * `P102_` for a pump card), best coverage first.
 */
export function suggestSlotPrefixes(
  slots: readonly TemplateSlot[],
  tags: ReadonlyArray<Pick<DesignerTag, 'id' | 'name'>>,
  limit = 8,
): SlotPrefixSuggestion[] {
  const suffixes = [...new Set(slots.map((slot) => normalizeTagName(slot.suffix)).filter(Boolean))]
  if (suffixes.length === 0) return []
  const found = new Map<string, Set<string>>()
  for (const tag of tags) {
    const normalized = normalizeTagName(tag.name)
    for (const suffix of suffixes) {
      if (!normalized.endsWith(suffix)) continue
      const prefix = prefixBefore(tag.name, suffix.length)
      const set = found.get(prefix) ?? new Set<string>()
      set.add(suffix)
      found.set(prefix, set)
    }
  }
  const minimum = Math.min(2, suffixes.length)
  return [...found.entries()]
    .filter(([, set]) => set.size >= minimum)
    .map(([prefix, set]) => ({
      prefix,
      matches: slots.filter((slot) => set.has(normalizeTagName(slot.suffix))).length,
    }))
    .sort(
      (left, right) =>
        right.matches - left.matches ||
        left.prefix.localeCompare(right.prefix, undefined, { numeric: true, sensitivity: 'base' }),
    )
    .slice(0, limit)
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
  remap: (tagId: string | undefined) => string | undefined,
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
      variables: template.variables.map((variable) => ({ ...variable, tagId: tag ? tag.id : remap(variable.tagId) })),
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
  /** Tag id per slot key (see `TemplateSlot`); slots without one stay unbound. */
  slotTags?: Readonly<Record<string, string>>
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
  const slotTags = options.slotTags ?? {}
  // A slot mapped to '' leaves what used its tag unbound.
  const remap = (tagId: string | undefined) =>
    tagId && Object.hasOwn(slotTags, tagId) ? slotTags[tagId] || undefined : tagId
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
    let bindings: WidgetBinding[] = widget.bindings.flatMap((binding) => {
      const tagId = tag && binding.tagId ? tag.id : remap(binding.tagId)
      return binding.tagId && !tagId ? [] : [{ ...structuredClone(binding), tagId }]
    })
    for (const slotBinding of widget.slotBindings ?? []) {
      const tagId = slotTags[slotBinding.slot]
      if (!tagId || bindings.some((binding) => binding.property === slotBinding.property)) continue
      bindings.push({ property: slotBinding.property, tagId, bindingType: 'READ', transform: {} })
    }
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
        remap,
      ),
      bindings,
      actions: (widget.actions ?? []).map((action) => {
        const isWrite = (action.action ?? action.type)?.toUpperCase() === 'WRITE_TAG'
        // Targets inside the definition (e.g. a popup a card opens) follow the new widget ids.
        const target =
          tag && isWrite
            ? tag.id
            : isWrite && action.target && Object.hasOwn(slotTags, action.target)
              ? remap(action.target)
              : action.target
                ? (idMap.get(action.target) ?? action.target)
                : action.target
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
