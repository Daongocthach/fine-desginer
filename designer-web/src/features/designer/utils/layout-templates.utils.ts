import type { TFunction } from 'i18next'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import {
  APP_HEADER_HEIGHT,
  SIDEBAR_TEMPLATE_WIDTH,
  type LayoutTemplateKey,
  type LayoutTemplatePartKey,
  type LayoutTemplateTheme,
} from '../constants/layout-templates.constants'
import { buildPlantSidebar } from './plant-sidebar-template.utils'
import { buildSignInForm } from './sign-in-template.utils'
import { applyAutoLayout } from './auto-layout.utils'
import { buildScadaHeader, buildScadaSidebar, scadaPalette, type ScadaChrome } from './scada-templates.utils'
import { defaultBindingProperty } from './binding.utils'
import type { SymbolDefinition, TemplateSlot } from './symbol.utils'
import type { TemplateNode } from './template-nodes.utils'

/** Root node of a template, drawn for `size` (full-screen templates: the screen size). */
function buildRoot(
  key: LayoutTemplatePartKey | 'plantSidebarDark' | 'plantSidebarLight' | 'signInForm',
  t: TFunction,
  theme: LayoutTemplateTheme,
  size: { width: number; height: number },
  chrome: ScadaChrome,
): TemplateNode {
  const p = scadaPalette(theme, chrome)
  switch (key) {
    case 'plantSidebarDark':
      return buildPlantSidebar(t, size, 'dark')
    case 'plantSidebarLight':
      return buildPlantSidebar(t, size, 'light')
    case 'appHeader':
      return buildScadaHeader(t, p, size.width)
    case 'leftSidebar':
      return buildScadaSidebar(t, p, size.height, SIDEBAR_TEMPLATE_WIDTH)
    case 'signInForm':
      return buildSignInForm(t, size, theme)
  }
}

export function buildLayoutTemplate(
  key: LayoutTemplateKey,
  t: TFunction,
  size: { width: number; height: number },
  theme: LayoutTemplateTheme = 'light',
): SymbolDefinition {
  if (key === 'appShell' || key === 'appShellLight')
    return buildAppShell(t, size, theme, key === 'appShellLight' ? 'white' : 'navy')
  return buildPart(key, t, size, theme)
}

/**
 * Header plus the left menu in one template. Each part keeps its own root widget
 * (and `layoutTemplateKey`), so it can be deleted on its own; the menu starts
 * below the header like `applyTemplateInsets` places them.
 */
function buildAppShell(
  t: TFunction,
  size: { width: number; height: number },
  theme: LayoutTemplateTheme,
  chrome: ScadaChrome,
): SymbolDefinition {
  const headerHeight = Math.min(APP_HEADER_HEIGHT, size.height)
  const menuSize = { width: size.width, height: Math.max(0, size.height - headerHeight) }
  const parts = [
    {
      prefix: 'h',
      dy: 0,
      definition: buildPart('appHeader', t, { width: size.width, height: headerHeight }, theme, chrome),
    },
    { prefix: 'l', dy: headerHeight, definition: buildPart('leftSidebar', t, menuSize, theme, chrome) },
  ]
  const slots: TemplateSlot[] = []
  for (const slot of parts.flatMap((part) => part.definition.slots ?? []))
    if (!slots.some((item) => item.key === slot.key)) slots.push(slot)
  let zIndex = 0
  const widgets = parts.flatMap(({ prefix, dy, definition }) => {
    const id = (value: string) => `${prefix}-${value}`
    return definition.widgets.map((widget) => ({
      ...widget,
      id: id(widget.id),
      parentWidgetId: widget.parentWidgetId ? id(widget.parentWidgetId) : null,
      y: widget.y + dy,
      zIndex: zIndex++,
      actions: (widget.actions ?? []).map((action) =>
        typeof action.target === 'string' ? { ...action, target: id(action.target) } : action,
      ),
    }))
  })
  return { width: size.width, height: size.height, ...(slots.length ? { slots, slotPrefix: '' } : {}), widgets }
}

function buildPart(
  key: LayoutTemplatePartKey | 'plantSidebarDark' | 'plantSidebarLight' | 'signInForm',
  t: TFunction,
  size: { width: number; height: number },
  theme: LayoutTemplateTheme,
  chrome: ScadaChrome = 'navy',
): SymbolDefinition {
  const root = buildRoot(key, t, theme, size, chrome)
  root.config = { ...root.config, layoutTemplateKey: key }
  const rootWidth = key === 'leftSidebar' ? SIDEBAR_TEMPLATE_WIDTH : size.width
  const flat: Array<{ node: TemplateNode; id: string; parentId: string | null; x: number; y: number }> = []
  const visit = (node: TemplateNode, parentId: string | null, x: number, y: number) => {
    const id = `t${flat.length + 1}`
    flat.push({ node, id, parentId, x, y })
    // Explicit positions are relative to the parent; otherwise staggered start
    // positions give the reading order an auto layout uses for children.
    node.children?.forEach((child, index) => visit(child, id, x + (child.x ?? index * 10), y + (child.y ?? index * 10)))
  }
  visit(root, null, 0, 0)
  // Node `ref`s give actions (e.g. a card opening its popup) the template ids of their targets.
  const idByRef = new Map(flat.flatMap(({ node, id }) => (node.ref ? [[node.ref, id] as const] : [])))
  const actionsById = new Map(
    flat.map(({ node, id }) => [
      id,
      (node.actions ?? []).map((action, actionIndex) => ({
        event: action.event,
        action: action.action,
        target:
          action.targetRef && idByRef.has(action.targetRef)
            ? (idByRef.get(action.targetRef) ?? null)
            : (action.target ?? null),
        config: action.config ?? {},
        sortOrder: actionIndex,
      })),
    ]),
  )

  const widgets = flat.map(({ node, id, parentId, x, y }, index) =>
    normalizeWidget({
      id,
      screenId: '',
      type: node.type,
      name: node.name,
      parentWidgetId: parentId,
      x,
      y,
      width: parentId ? (node.width ?? 120) : rootWidth,
      height: parentId ? (node.height ?? 80) : size.height,
      rotation: 0,
      zIndex: index,
      visible: true,
      config: {
        ...node.config,
        ...(node.children && !node.layout ? { scaleTemplateChildren: true } : {}),
        ...(node.layout ? { autoLayout: node.layout } : {}),
        ...(node.item ? { layoutItem: node.item } : {}),
      },
      bindings: [],
      actions: [],
    }),
  )
  const laidOut = applyAutoLayout(widgets, size)
  // Slots: one per suffix (widgets showing the same tag share it), in drawing order.
  const slots: TemplateSlot[] = []
  const slotBindingsById = new Map(
    flat.map(({ node, id }) => [
      id,
      (node.slots ?? []).map((slot) => {
        if (!slots.some((item) => item.key === slot.suffix))
          slots.push({ key: slot.suffix, label: slot.label, suffix: slot.suffix })
        return { property: slot.property ?? defaultBindingProperty(node.type), slot: slot.suffix }
      }),
    ]),
  )
  return {
    width: size.width,
    height: size.height,
    ...(slots.length ? { slots, slotPrefix: '' } : {}),
    widgets: laidOut.map((item) => ({
      id: item.id,
      type: item.type,
      name: item.name,
      parentWidgetId: item.parentWidgetId,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      rotation: 0,
      zIndex: item.zIndex,
      visible: true,
      config: item.config,
      bindings: [],
      actions: actionsById.get(item.id) ?? [],
      ...(slotBindingsById.get(item.id)?.length ? { slotBindings: slotBindingsById.get(item.id) } : {}),
    })),
  }
}
