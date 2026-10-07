import {
  BellRing,
  Blocks,
  Bot,
  Cable,
  Code2,
  Database,
  DatabaseZap,
  Languages,
  Layers3,
  LayoutTemplate,
  Settings2,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import type { ProjectSidebarTab } from '../types/designer.types'

export type ProjectNavItemId = ProjectSidebarTab | 'database'

export interface ProjectNavItemDef {
  id: ProjectNavItemId
  kind: 'tab' | 'dialog' | 'route'
  labelKey: string
  shortLabelKey: string
  icon: LucideIcon
}

export const PROJECT_NAV_ITEMS: readonly ProjectNavItemDef[] = [
  {
    id: 'widgets',
    kind: 'tab',
    labelKey: 'designer.sidebar.widgetsLabel',
    shortLabelKey: 'designer.sidebar.widgets',
    icon: Blocks,
  },
  {
    id: 'templates',
    kind: 'tab',
    labelKey: 'designer.sidebar.templatesLabel',
    shortLabelKey: 'designer.sidebar.templates',
    icon: LayoutTemplate,
  },
  {
    id: 'screens',
    kind: 'tab',
    labelKey: 'designer.sidebar.screensLabel',
    shortLabelKey: 'designer.sidebar.screens',
    icon: Layers3,
  },
  {
    id: 'communication',
    kind: 'tab',
    labelKey: 'designer.sidebar.communicationLabel',
    shortLabelKey: 'designer.sidebar.communication',
    icon: Cable,
  },
  {
    id: 'database',
    kind: 'route',
    labelKey: 'designer.sidebar.databaseLabel',
    shortLabelKey: 'designer.sidebar.database',
    icon: DatabaseZap,
  },
  {
    id: 'tags',
    kind: 'dialog',
    labelKey: 'designer.sidebar.tagsLabel',
    shortLabelKey: 'designer.sidebar.tags',
    icon: Database,
  },
  {
    id: 'code',
    kind: 'tab',
    labelKey: 'designer.sidebar.codeLabel',
    shortLabelKey: 'designer.sidebar.code',
    icon: Code2,
  },
  {
    id: 'alarms',
    kind: 'tab',
    labelKey: 'designer.sidebar.alarmsLabel',
    shortLabelKey: 'designer.sidebar.alarms',
    icon: BellRing,
  },
  {
    id: 'agent',
    kind: 'tab',
    labelKey: 'designer.sidebar.agentLabel',
    shortLabelKey: 'designer.sidebar.agent',
    icon: Bot,
  },
  {
    id: 'languages',
    kind: 'dialog',
    labelKey: 'designer.sidebar.languagesLabel',
    shortLabelKey: 'designer.sidebar.languages',
    icon: Languages,
  },
  {
    id: 'access',
    kind: 'dialog',
    labelKey: 'runtime.access.sidebarLabel',
    shortLabelKey: 'runtime.access.sidebarShort',
    icon: ShieldCheck,
  },
  {
    id: 'settings',
    kind: 'tab',
    labelKey: 'designer.sidebar.settingsLabel',
    shortLabelKey: 'designer.sidebar.settings',
    icon: Settings2,
  },
] as const
