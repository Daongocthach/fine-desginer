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

/** Replaces a tag by another on every screen and event handler of the project (server side). */
export function replaceTagInProject(projectId: string, fromTagId: string, toTagId: string) {
  return api.post<{ changes: number; handlers: number; screenIds: string[] }>(
    `/projects/${encodeURIComponent(projectId)}/tag-usages/replace`,
    { fromTagId, toTagId },
  )
}
