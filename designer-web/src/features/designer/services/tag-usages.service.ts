import { api } from '@/services/api'

export type TagUsageKind = 'binding' | 'formula' | 'write' | 'script' | 'event' | 'popupParam' | 'config' | 'handler'

export interface TagUsage {
  tagId: string
  kind: TagUsageKind
  screenId: string | null
  screenName: string | null
  widgetId: string | null
  widgetName: string | null
  detail: string | null
}

export interface TagUsageReport {
  usages: TagUsage[]
  /** References to tag ids that are not tags of the project. */
  broken: TagUsage[]
  unusedTagIds: string[]
}

export function getTagUsages(projectId: string, signal?: AbortSignal) {
  return api.get<TagUsageReport>(`/projects/${encodeURIComponent(projectId)}/tag-usages`, { signal })
}
