import { Link2, Settings, type LucideIcon } from 'lucide-react'
import type { ProjectSidebarTab } from '../types/designer.types'

export type ProjectNavItemId = ProjectSidebarTab

export interface ProjectNavItemDef {
  id: ProjectNavItemId
  kind: 'tab' | 'dialog'
  labelKey: string
  /** Full name shown in the header menu. */
  menuLabelKey: string
  /** Shown as an icon pill after the text menu items instead of as a text item. */
  pillIcon?: LucideIcon
}

export const PROJECT_NAV_ITEMS: readonly ProjectNavItemDef[] = [
  {
    id: 'screens',
    kind: 'tab',
    labelKey: 'designer.sidebar.screensLabel',
    menuLabelKey: 'designer.sidebar.menu.screens',
  },
  {
    id: 'templates',
    kind: 'tab',
    labelKey: 'designer.sidebar.templatesLabel',
    menuLabelKey: 'designer.sidebar.menu.templates',
  },
  {
    id: 'widgets',
    kind: 'tab',
    labelKey: 'designer.sidebar.widgetsLabel',
    menuLabelKey: 'designer.sidebar.menu.widgets',
  },
  {
    id: 'communication',
    kind: 'tab',
    labelKey: 'designer.sidebar.communicationLabel',
    menuLabelKey: 'designer.sidebar.menu.communication',
  },
  {
    id: 'tags',
    kind: 'dialog',
    labelKey: 'designer.sidebar.tagsLabel',
    menuLabelKey: 'designer.sidebar.menu.tags',
  },
  {
    id: 'database',
    kind: 'tab',
    labelKey: 'designer.sidebar.databaseLabel',
    menuLabelKey: 'designer.sidebar.menu.database',
  },
  {
    id: 'code',
    kind: 'tab',
    labelKey: 'designer.sidebar.codeLabel',
    menuLabelKey: 'designer.sidebar.menu.code',
  },
  {
    id: 'agent',
    kind: 'tab',
    labelKey: 'designer.sidebar.agentLabel',
    menuLabelKey: 'designer.sidebar.menu.agent',
  },
  {
    id: 'languages',
    kind: 'dialog',
    labelKey: 'designer.sidebar.languagesLabel',
    menuLabelKey: 'designer.sidebar.menu.languages',
  },
  {
    id: 'access',
    kind: 'dialog',
    labelKey: 'runtime.access.sidebarLabel',
    menuLabelKey: 'designer.sidebar.menu.access',
    pillIcon: Link2,
  },
  {
    id: 'settings',
    kind: 'tab',
    labelKey: 'designer.sidebar.settingsLabel',
    menuLabelKey: 'designer.sidebar.menu.settings',
    pillIcon: Settings,
  },
] as const
