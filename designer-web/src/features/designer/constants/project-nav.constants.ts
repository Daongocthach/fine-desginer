import {
  Bot,
  Blocks,
  Code2,
  Database,
  Globe,
  Languages,
  LayoutTemplate,
  Link2,
  Monitor,
  Network,
  Settings,
  Tags,
  type LucideIcon,
} from 'lucide-react'
import type { ProjectSidebarTab } from '../types/designer.types'

export type ProjectNavItemId = ProjectSidebarTab

export interface ProjectNavItemDef {
  id: ProjectNavItemId
  kind: 'tab' | 'dialog'
  labelKey: string
  /** Full name shown in the header menu. */
  menuLabelKey: string
  icon: LucideIcon
}

export const PROJECT_NAV_ITEMS: readonly ProjectNavItemDef[] = [
  {
    id: 'screens',
    icon: Monitor,
    kind: 'tab',
    labelKey: 'designer.sidebar.screensLabel',
    menuLabelKey: 'designer.sidebar.menu.screens',
  },
  {
    id: 'templates',
    icon: LayoutTemplate,
    kind: 'tab',
    labelKey: 'designer.sidebar.templatesLabel',
    menuLabelKey: 'designer.sidebar.menu.templates',
  },
  {
    id: 'widgets',
    icon: Blocks,
    kind: 'tab',
    labelKey: 'designer.sidebar.widgetsLabel',
    menuLabelKey: 'designer.sidebar.menu.widgets',
  },
  {
    id: 'communication',
    icon: Network,
    kind: 'tab',
    labelKey: 'designer.sidebar.communicationLabel',
    menuLabelKey: 'designer.sidebar.menu.communication',
  },
  {
    id: 'tags',
    icon: Tags,
    kind: 'tab',
    labelKey: 'designer.sidebar.tagsLabel',
    menuLabelKey: 'designer.sidebar.menu.tags',
  },
  {
    id: 'database',
    icon: Database,
    kind: 'tab',
    labelKey: 'designer.sidebar.databaseLabel',
    menuLabelKey: 'designer.sidebar.menu.database',
  },
  {
    id: 'restApi',
    icon: Globe,
    kind: 'tab',
    labelKey: 'designer.sidebar.restApiLabel',
    menuLabelKey: 'designer.sidebar.menu.restApi',
  },
  {
    id: 'code',
    icon: Code2,
    kind: 'tab',
    labelKey: 'designer.sidebar.codeLabel',
    menuLabelKey: 'designer.sidebar.menu.code',
  },
  {
    id: 'agent',
    icon: Bot,
    kind: 'tab',
    labelKey: 'designer.sidebar.agentLabel',
    menuLabelKey: 'designer.sidebar.menu.agent',
  },
  {
    id: 'languages',
    icon: Languages,
    kind: 'dialog',
    labelKey: 'designer.sidebar.languagesLabel',
    menuLabelKey: 'designer.sidebar.menu.languages',
  },
  {
    id: 'access',
    kind: 'dialog',
    labelKey: 'runtime.access.sidebarLabel',
    menuLabelKey: 'designer.sidebar.menu.access',
    icon: Link2,
  },
  {
    id: 'settings',
    kind: 'tab',
    labelKey: 'designer.sidebar.settingsLabel',
    menuLabelKey: 'designer.sidebar.menu.settings',
    icon: Settings,
  },
] as const
