import type { TFunction } from 'i18next'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import {
  SIDEBAR_TEMPLATE_WIDTH,
  type LayoutTemplateKey,
  type LayoutTemplateTheme,
} from '../constants/layout-templates.constants'
import { applyAutoLayout } from './auto-layout.utils'
import {
  SCADA_OVERVIEW_SIZE,
  buildAlarmPanel,
  buildDailyPanel,
  buildEventPanel,
  buildInstrumentUnit,
  buildKpiPanel,
  buildMotorUnit,
  buildProcessPanel,
  buildPumpUnit,
  buildScadaHeader,
  buildScadaOverview,
  buildScadaShell,
  buildScadaSidebar,
  buildStatusPanel,
  buildTankUnit,
  buildTrendPanel,
  buildValveUnit,
  scadaPalette,
  scaleTemplateNode,
} from './scada-templates.utils'
import {
  FACTORY_SCREEN_SIZE,
  buildEquipmentScreen,
  buildHistoryScreen,
  buildSettingsScreen,
  buildTrendScreen,
} from './factory-templates.utils'
import { defaultBindingProperty } from './binding.utils'
import type { SymbolDefinition, TemplateSlot } from './symbol.utils'
import type { TemplateNode } from './template-nodes.utils'

/** Root node of a template, drawn for `size` (full-screen templates: the screen size). */
function buildRoot(
  key: LayoutTemplateKey,
  t: TFunction,
  theme: LayoutTemplateTheme,
  size: { width: number; height: number },
): TemplateNode {
  const p = scadaPalette(theme)
  const whole = { x: 0, y: 0, ...size }
  switch (key) {
    case 'pumpStationOverview': {
      const { width, height } = SCADA_OVERVIEW_SIZE
      return scaleTemplateNode(buildScadaOverview(t, p), size.width / width, size.height / height)
    }
    case 'scadaShell':
      return buildScadaShell(t, p, size)
    case 'appHeader':
      return buildScadaHeader(t, p, size.width)
    case 'leftSidebar':
    case 'rightSidebar':
      return buildScadaSidebar(t, p, size.height, SIDEBAR_TEMPLATE_WIDTH)
    case 'processDiagram':
      return buildProcessPanel(t, p, whole)
    case 'pumpUnit':
      return buildPumpUnit(t, p, whole)
    case 'tankUnit':
      return buildTankUnit(t, p, whole)
    case 'valveUnit':
      return buildValveUnit(t, p, whole)
    case 'motorUnit':
      return buildMotorUnit(t, p, whole)
    case 'instrumentUnit':
      return buildInstrumentUnit(t, p, whole)
    case 'kpiTiles':
      return buildKpiPanel(t, p, whole)
    case 'systemStatus':
      return buildStatusPanel(t, p, whole)
    case 'dailySummary':
      return buildDailyPanel(t, p, whole)
    case 'flowTrend':
      return buildTrendPanel(t, p, whole)
    case 'activeAlarms':
      return buildAlarmPanel(t, p, whole)
    case 'eventLog':
      return buildEventPanel(t, p, whole)
    case 'factoryEquipment':
    case 'factorySettings':
    case 'factoryTrends':
    case 'factoryHistory': {
      const build = {
        factoryEquipment: buildEquipmentScreen,
        factorySettings: buildSettingsScreen,
        factoryTrends: buildTrendScreen,
        factoryHistory: buildHistoryScreen,
      }[key]
      const { width, height } = FACTORY_SCREEN_SIZE
      return scaleTemplateNode(build(t, p), size.width / width, size.height / height)
    }
  }
}

export function buildLayoutTemplate(
  key: LayoutTemplateKey,
  t: TFunction,
  size: { width: number; height: number },
  theme: LayoutTemplateTheme = 'light',
): SymbolDefinition {
  const root = buildRoot(key, t, theme, size)
  root.config = { ...root.config, layoutTemplateKey: key }
  const isSidebar = key === 'leftSidebar' || key === 'rightSidebar'
  const rootWidth = isSidebar ? SIDEBAR_TEMPLATE_WIDTH : size.width
  const rootX = key === 'rightSidebar' ? Math.max(0, size.width - SIDEBAR_TEMPLATE_WIDTH) : 0
  const flat: Array<{ node: TemplateNode; id: string; parentId: string | null; x: number; y: number }> = []
  const visit = (node: TemplateNode, parentId: string | null, x: number, y: number) => {
    const id = `t${flat.length + 1}`
    flat.push({ node, id, parentId, x, y })
    // Explicit positions are relative to the parent; otherwise staggered start
    // positions give the reading order an auto layout uses for children.
    node.children?.forEach((child, index) => visit(child, id, x + (child.x ?? index * 10), y + (child.y ?? index * 10)))
  }
  visit(root, null, rootX, 0)
  // Node `ref`s give actions (e.g. a card opening its popup) the template ids of their targets.
  const idByRef = new Map(flat.flatMap(({ node, id }) => (node.ref ? [[node.ref, id] as const] : [])))
  const actionsById = new Map(
    flat.map(({ node, id }) => [
      id,
      (node.actions ?? []).map((action) => ({
        event: action.event,
        action: action.action,
        ...(action.targetRef && idByRef.has(action.targetRef) ? { target: idByRef.get(action.targetRef) } : {}),
        config: {},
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
