import type { DesignerWidget, WidgetCreateInput } from '@/features/widgets/types'
import { remapTagIds } from '@/features/widgets/utils/popup-params.utils'
import { createWidgetId, normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import { toDesignerScreen, toSaveScreenDesignPayload } from './design-payload.utils'
import { instantiateSymbol, type InstantiateOptions, type SymbolDefinition } from './symbol.utils'

/**
 * Linked components: every widget inserted from a saved component carries
 * `config.symbolInstance`, so the copy stays linked to its component. When
 * the component is saved again (higher revision), the copy can be updated:
 * it is rebuilt from the new definition at the same place, with the same
 * tags and the same widget ids (so actions and translations that point at
 * them keep working). Changes made by hand inside the copy are replaced.
 */
export interface SymbolInstanceRef {
  /** Id shared by all widgets of one inserted copy. */
  id: string
  symbolId: string
  revision: number
  /** Id of the widget inside the component definition. */
  local: string
  /** Tags the copy was inserted with (slot key → tag id); kept on its top-level widgets. */
  slotTags?: Record<string, string>
}

export function symbolInstanceOf(widget: Pick<DesignerWidget, 'config'> | undefined): SymbolInstanceRef | undefined {
  const raw = widget?.config?.symbolInstance
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const ref = raw as Partial<SymbolInstanceRef>
  return typeof ref.id === 'string' &&
    typeof ref.symbolId === 'string' &&
    typeof ref.revision === 'number' &&
    typeof ref.local === 'string'
    ? (ref as SymbolInstanceRef)
    : undefined
}

/** `instantiateSymbol` with every created widget linked to component `link` (one new copy). */
export function instantiateLinkedSymbol(
  definition: SymbolDefinition,
  at: { x: number; y: number },
  screenId: string,
  baseZ: number,
  options: InstantiateOptions,
  link: { symbolId: string; revision: number; instanceId?: string },
): WidgetCreateInput[] {
  const created = instantiateSymbol(definition, at, screenId, baseZ, options)
  const id = link.instanceId ?? createWidgetId()
  return created.map((widget, index) => {
    const local = definition.widgets[index]
    const ref: SymbolInstanceRef = {
      id,
      symbolId: link.symbolId,
      revision: link.revision,
      local: local?.id ?? '',
      ...(local && !local.parentWidgetId ? { slotTags: { ...(options.slotTags ?? {}) } } : {}),
    }
    return { ...widget, config: { ...(widget.config ?? {}), symbolInstance: ref } }
  })
}

/** Widgets of copy `instanceId`. */
export function instanceWidgets(widgets: readonly DesignerWidget[], instanceId: string): DesignerWidget[] {
  return widgets.filter((widget) => symbolInstanceOf(widget)?.id === instanceId)
}

/** Copies on the screen whose component has a newer revision: instance id → newer revision. */
export function outdatedInstances(
  widgets: readonly DesignerWidget[],
  symbols: ReadonlyArray<{ id: string; revision: number }>,
): Map<string, { symbolId: string; revision: number; latest: number }> {
  const latest = new Map(symbols.map((symbol) => [symbol.id, symbol.revision]))
  const result = new Map<string, { symbolId: string; revision: number; latest: number }>()
  for (const widget of widgets) {
    const ref = symbolInstanceOf(widget)
    const current = ref ? latest.get(ref.symbolId) : undefined
    if (ref && current !== undefined && current > ref.revision && !result.has(ref.id))
      result.set(ref.id, { symbolId: ref.symbolId, revision: ref.revision, latest: current })
  }
  return result
}

/**
 * Changes that rebuild copy `instanceId` from `definition` (revision
 * `revision`): its widgets are removed and added again, keeping the copy's
 * place, parent, stacking, tags and widget ids. Widgets the user put inside
 * the copy are kept. Null when the copy is not on the screen.
 */
export function updateSymbolInstance(
  widgets: readonly DesignerWidget[],
  instanceId: string,
  definition: SymbolDefinition,
  link: { symbolId: string; revision: number },
  screenId: string,
): { remove: string[]; add: WidgetCreateInput[] } | null {
  const old = instanceWidgets(widgets, instanceId)
  if (!old.length || !definition.widgets.length) return null
  const oldIds = new Set(old.map((widget) => widget.id))
  const slotTags = old.map((widget) => symbolInstanceOf(widget)?.slotTags).find(Boolean) ?? {}
  const root = old.find((widget) => !widget.parentWidgetId || !oldIds.has(widget.parentWidgetId))
  const definitionMinX = Math.min(...definition.widgets.map((widget) => widget.x))
  const definitionMinY = Math.min(...definition.widgets.map((widget) => widget.y))
  const definitionMinZ = Math.min(...definition.widgets.map((widget) => widget.zIndex))
  const origin = {
    x: Math.min(...old.map((widget) => widget.x)) - definitionMinX,
    y: Math.min(...old.map((widget) => widget.y)) - definitionMinY,
  }
  const baseZ = Math.min(...old.map((widget) => widget.zIndex)) - definitionMinZ
  const created = instantiateLinkedSymbol(
    definition,
    origin,
    screenId,
    baseZ,
    { slotTags, parentWidgetId: root?.parentWidgetId && !oldIds.has(root.parentWidgetId) ? root.parentWidgetId : null },
    { ...link, instanceId },
  )
  // Widgets that still exist in the new definition keep their ids.
  const oldByLocal = new Map(
    old.flatMap((widget) => {
      const local = symbolInstanceOf(widget)?.local
      return local ? [[local, widget.id] as const] : []
    }),
  )
  const idMap: Record<string, string> = {}
  created.forEach((widget, index) => {
    const previous = oldByLocal.get(definition.widgets[index]?.id ?? '')
    if (widget.id && previous) idMap[widget.id.toLowerCase()] = previous
  })
  const add = remapTagIds(created, Object.keys(idMap).length ? idMap : undefined)
  // Widgets placed inside the copy by hand stay (their parent keeps its id when it still exists).
  const keptIds = new Set(add.flatMap((widget) => (widget.id ? [widget.id] : [])))
  const foreign = widgets.filter(
    (widget) => !oldIds.has(widget.id) && widget.parentWidgetId && oldIds.has(widget.parentWidgetId),
  )
  const foreignAll = collectDescendants(widgets, foreign)
  return {
    remove: [...oldIds],
    add: [
      ...add,
      ...foreignAll.map((widget) =>
        widget.parentWidgetId && oldIds.has(widget.parentWidgetId) && !keptIds.has(widget.parentWidgetId)
          ? { ...widget, parentWidgetId: root?.parentWidgetId ?? null }
          : widget,
      ),
    ],
  }
}

function collectDescendants(widgets: readonly DesignerWidget[], roots: readonly DesignerWidget[]): DesignerWidget[] {
  const result = [...roots]
  const ids = new Set(roots.map((widget) => widget.id))
  let grew = true
  while (grew) {
    grew = false
    for (const widget of widgets)
      if (widget.parentWidgetId && ids.has(widget.parentWidgetId) && !ids.has(widget.id)) {
        ids.add(widget.id)
        result.push(widget)
        grew = true
      }
  }
  return result
}

/** Patches that unlink copy `instanceId` from its component (it becomes plain widgets). */
export function detachSymbolInstance(widgets: readonly DesignerWidget[], instanceId: string) {
  return instanceWidgets(widgets, instanceId).map((widget) => {
    const config = { ...widget.config }
    delete config.symbolInstance
    return { id: widget.id, patch: { config } }
  })
}

/** Definition without the links its widgets had on the screen it was saved from (a copy saved as a component). */
export function stripSymbolLinks(definition: SymbolDefinition | null): SymbolDefinition | null {
  if (!definition || !definition.widgets.some((widget) => widget.config?.symbolInstance !== undefined))
    return definition
  return {
    ...definition,
    widgets: definition.widgets.map((widget) => {
      if (widget.config?.symbolInstance === undefined) return widget
      const config = { ...widget.config }
      delete config.symbolInstance
      return { ...widget, config }
    }),
  }
}

/**
 * Updates the outdated copies of component `symbol` on every screen of the
 * project except `skipScreenId` (the open one, updated in the designer). Each
 * changed screen is saved at the version it was read with, so a screen edited
 * meanwhile is left alone (reported in `conflicts`).
 */
export async function updateLinkedCopiesInProject(
  projectId: string,
  symbol: { id: string; revision: number; definition: SymbolDefinition },
  skipScreenId?: string,
): Promise<{ screens: number; copies: number; conflicts: string[] }> {
  // Only the API services load on demand: the payload and widget helpers are
  // imported statically elsewhere in the designer, so a dynamic import of
  // them would not split anything off.
  const [{ listProjectScreens, saveScreenDesign }, { listScreenWidgets }] = await Promise.all([
    import('@/features/screens/services/screen.service'),
    import('@/features/widgets/services/widget.service'),
  ])
  const screens = await listProjectScreens(projectId)
  let changedScreens = 0
  let copies = 0
  const conflicts: string[] = []
  for (const screen of screens) {
    if (screen.id === skipScreenId) continue
    let widgets: DesignerWidget[] = await listScreenWidgets(screen.id)
    const outdated = [...outdatedInstances(widgets, [symbol]).keys()]
    if (!outdated.length) continue
    for (const instanceId of outdated) {
      const changes = updateSymbolInstance(
        widgets,
        instanceId,
        symbol.definition,
        { symbolId: symbol.id, revision: symbol.revision },
        screen.id,
      )
      if (!changes) continue
      const removed = new Set(changes.remove)
      widgets = [...widgets.filter((widget) => !removed.has(widget.id)), ...changes.add.map(normalizeWidget)]
      copies++
    }
    try {
      await saveScreenDesign(screen.id, {
        ...toSaveScreenDesignPayload(toDesignerScreen(screen), widgets),
        expectedVersion: screen.designVersion,
      })
      changedScreens++
    } catch {
      conflicts.push(screen.name)
    }
  }
  return { screens: changedScreens, copies, conflicts }
}
