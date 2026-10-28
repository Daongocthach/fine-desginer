import type { QueryKey } from '@tanstack/react-query'
import { databaseConnectionKeys } from '@/features/database-connections/database-connections.keys'
import { datasourceKeys } from '@/features/datasources/datasources.keys'
import { codeKeys } from '@/features/project-code/project-code.keys'
import { projectKeys } from '@/features/projects/projects.keys'
import { runtimeAdminKeys } from '@/features/runtime/runtime.keys'
import { screenKeys } from '@/features/screens/screens.keys'
import { tagKeys } from '@/features/tags/tags.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { designerAgentKeys, symbolKeys } from '../designer.keys'
import type { ProjectChangeScope } from '../types/collaboration.types'

export interface QueryInvalidation {
  queryKey: QueryKey
  /** Only this exact key, not the keys nested below it. */
  exact?: boolean
}

export interface ProjectChange {
  scope: ProjectChangeScope
  screenId: string | null
}

/**
 * Queries to refetch after another user changed part of the project. Only
 * active queries refetch, so listing a key nobody shows costs nothing.
 * Design changes of the open screen are left to collaboration (relayed
 * changes and `saved`); the screen detail carries its design version, so
 * refetching it lets `useDesignerRemoteSync` reload a clean editor.
 */
export function projectChangeInvalidations(
  change: ProjectChange,
  projectId: string,
  openScreenId: string,
): QueryInvalidation[] {
  const openScreen = { queryKey: screenKeys.detail(openScreenId), exact: true }
  const projectDetail = { queryKey: projectKeys.detail(projectId), exact: true }
  switch (change.scope) {
    case 'project':
      return [
        projectDetail,
        { queryKey: projectKeys.publication(projectId) },
        { queryKey: projectKeys.list() },
        // Screen size follows the project.
        openScreen,
      ]
    case 'screens':
      return [
        { queryKey: screenKeys.project(projectId) },
        { queryKey: change.screenId ? screenKeys.detail(change.screenId) : screenKeys.all },
        openScreen,
      ]
    case 'design':
      if (change.screenId === openScreenId) return [{ queryKey: screenKeys.project(projectId) }]
      return [
        { queryKey: screenKeys.project(projectId) },
        ...(change.screenId
          ? [
              { queryKey: screenKeys.detail(change.screenId), exact: true },
              { queryKey: widgetKeys.screen(change.screenId) },
              { queryKey: designerAgentKeys.context(change.screenId) },
            ]
          : []),
      ]
    case 'tags':
      return [{ queryKey: tagKeys.project(projectId) }]
    case 'datasources':
      return [{ queryKey: datasourceKeys.project(projectId) }, { queryKey: tagKeys.project(projectId) }]
    case 'symbols':
      return [{ queryKey: symbolKeys.project(projectId) }]
    case 'code':
      return [{ queryKey: codeKeys.project(projectId) }]
    case 'localization':
      // Language and translation edits also change stored texts of screens.
      return [{ queryKey: projectKeys.localization(projectId) }, openScreen]
    case 'members':
      return [{ queryKey: projectKeys.members(projectId) }, projectDetail]
    case 'runtime':
      return [{ queryKey: runtimeAdminKeys.project(projectId) }]
    case 'database-connections':
      return [{ queryKey: databaseConnectionKeys.project(projectId) }]
    case 'library':
      return [{ queryKey: projectKeys.releases(projectId) }, projectDetail]
    case 'widgets':
      return [openScreen, ...(change.screenId ? [] : [{ queryKey: widgetKeys.all }])]
    case 'agent-drafts':
      return [
        {
          queryKey: change.screenId ? designerAgentKeys.mcpDraft(change.screenId) : designerAgentKeys.mcpDrafts(),
        },
      ]
    default:
      return []
  }
}

/** Merges invalidations of several changes, dropping duplicate keys. */
export function mergeInvalidations(lists: QueryInvalidation[][]): QueryInvalidation[] {
  const byKey = new Map<string, QueryInvalidation>()
  for (const item of lists.flat()) {
    const id = JSON.stringify(item.queryKey)
    const existing = byKey.get(id)
    // A prefix invalidation covers the exact one.
    if (!existing || (existing.exact && !item.exact)) byKey.set(id, item)
  }
  return [...byKey.values()]
}
